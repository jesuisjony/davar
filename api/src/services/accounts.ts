import { and, eq, inArray, isNotNull, isNull, like, sql } from "drizzle-orm";
import { withSavepoint, type Ctx, type DatabaseOrTx } from "../db/client.js";
import { assemblies, authAttempts, identities, rateLimits, users } from "../db/schema.js";
import { derivedHmacHex } from "../lib/codec.js";
import { decryptionKeys } from "../lib/config.js";
import { DomainError } from "../lib/errors.js";
import { isUniqueViolation } from "../lib/pgErrors.js";
import { dec, enc } from "./fields.js";

export async function subjectDigest(
	subject: string,
	deterministicKey: string,
): Promise<string> {
	return derivedHmacHex(`identity-subject:${subject}`, deterministicKey);
}

const PROVIDERS = ["google", "apple", "facebook", "telegram", "x", "email"] as const;

export async function resolveAccount(
	db: DatabaseOrTx,
	input: {
		provider: string;
		subject: string;
		linkingUserId?: string | null;
		primaryKey: string;
		deterministicKey: string;
	},
): Promise<{ id: string }> {
	if (!(PROVIDERS as readonly string[]).includes(input.provider)) {
		throw new DomainError("invalid_provider");
	}
	if (!input.subject) throw new DomainError("invalid_subject");
	const digest = await subjectDigest(input.subject, input.deterministicKey);
	if (input.linkingUserId) {
		// Mirrors Rails' linking_user&.lock!: serialize linkers on the user.
		const locked = await db.execute(
			sql`SELECT id FROM users WHERE id = ${input.linkingUserId} FOR UPDATE`,
		);
		if (!locked[0]) throw new DomainError("not_found", 404);
	}
	// Rails retries a lost insert-or-find race indefinitely; three bounded
	// attempts are enough in practice and cannot spin forever.
	for (let attempt = 0; attempt < 3; attempt++) {
		const found = await db
			.select()
			.from(identities)
			.where(and(eq(identities.provider, input.provider), eq(identities.subjectDigest, digest)))
			.limit(1);
		const identity = found[0];
		if (identity) {
			if (input.linkingUserId && identity.userId !== input.linkingUserId) {
				throw new DomainError("identity_already_linked", 409);
			}
			return { id: identity.userId };
		}
		try {
			return await withSavepoint(db, async (sp) => {
				let userId = input.linkingUserId ?? null;
				if (!userId) {
					const created = await sp
						.insert(users)
						.values({ displayName: await enc("Reader", input.primaryKey) })
						.returning({ id: users.id });
					const row = created[0];
					if (!row) throw new Error("User insert failed");
					userId = row.id;
				}
				await sp.insert(identities).values({
					userId,
					provider: input.provider,
					subject: await enc(input.subject, input.primaryKey),
					subjectDigest: digest,
				});
				return { id: userId };
			});
		} catch (error) {
			if (!isUniqueViolation(error)) throw error;
			if (input.linkingUserId) throw new DomainError("identity_already_linked", 409);
		}
	}
	const found = await db
		.select()
		.from(identities)
		.where(and(eq(identities.provider, input.provider), eq(identities.subjectDigest, digest)))
		.limit(1);
	if (!found[0]) throw new Error("Identity resolution failed");
	return { id: found[0].userId };
}

export async function deleteAccount({ db, config }: Ctx, userId: string): Promise<void> {
	await db.transaction(async (tx) => {
		await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
		const [led] = await tx.select({ id: assemblies.id }).from(assemblies)
			.where(eq(assemblies.leaderId, userId));
		if (led) throw new DomainError("assembly_leader", 409);

		const emails = await tx.select({ digest: identities.subjectDigest }).from(identities)
			.where(and(eq(identities.userId, userId), eq(identities.provider, "email")));
		if (emails.length) {
			const digests = emails.map(({ digest }) => digest);
			await tx.delete(authAttempts).where(inArray(authAttempts.emailDigest, digests));
			const legacy = await tx.select({ id: authAttempts.id, email: authAttempts.email })
				.from(authAttempts)
				.where(and(isNull(authAttempts.emailDigest), isNotNull(authAttempts.email)));
			for (const attempt of legacy) {
				const email = await dec(attempt.email, decryptionKeys(config));
				if (email && digests.includes(await subjectDigest(email, config.encryptionDeterministicKey))) {
					await tx.delete(authAttempts).where(eq(authAttempts.id, attempt.id));
				}
			}
		}

		await tx.execute(sql`
			DELETE FROM notifications
			WHERE data->>'membership_id' IN (SELECT id::text FROM memberships WHERE user_id = ${userId})
			   OR data->>'endorsement_id' IN (
				SELECT id::text FROM endorsements WHERE applicant_id = ${userId} OR leader_id = ${userId}
			   )
		`);
		await tx.delete(rateLimits).where(like(rateLimits.bucket, `%/${userId}/%`));
		await tx.delete(users).where(eq(users.id, userId));
	});
}
