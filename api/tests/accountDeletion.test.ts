import { beforeEach, describe, expect, test } from "bun:test";
import { assemblies, authAttempts, endorsements, memberships, notifications } from "../src/db/schema.js";
import { resolveAccount } from "../src/services/accounts.js";
import { dec, enc } from "../src/services/fields.js";
import { authHeaders, createUser, makeTestContext, testDb, truncateAll } from "./helper.js";

beforeEach(truncateAll);

const path = "/api/v1/account";

async function joinAssembly(memberId: string) {
	const { db } = testDb();
	const leaderId = await createUser({ leaderVerified: true });
	const [assembly] = await db.insert(assemblies)
		.values({ leaderId, name: "Local", kind: "online" }).returning();
	const [membership] = await db.insert(memberships)
		.values({ userId: memberId, assemblyId: assembly!.id, state: "member" }).returning();
	return { leaderId, membershipId: membership!.id };
}

describe("DELETE /account", () => {
	test("requires authentication", async () => {
		const { app } = makeTestContext();
		expect((await app.request(path, { method: "DELETE" })).status).toBe(401);
	});

	test("refuses a leader without disturbing the assembly, member or session", async () => {
		const { app } = makeTestContext();
		const member = await createUser();
		const { leaderId } = await joinAssembly(member);
		const headers = await authHeaders(leaderId);
		const response = await app.request(path, { method: "DELETE", headers });
		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({ error: { code: "assembly_leader" } });
		expect((await app.request(path, { headers })).status).toBe(200);
		const { sql } = testDb();
		expect(await sql`
			SELECT 1 FROM assemblies a JOIN memberships m ON m.assembly_id = a.id
			WHERE a.leader_id = ${leaderId} AND m.user_id = ${member} AND m.state = 'member'
		`).toHaveLength(1);
	});

	test("throttles repeated deletion attempts per account", async () => {
		const { app } = makeTestContext();
		const { leaderId } = await joinAssembly(await createUser());
		const headers = await authHeaders(leaderId);
		for (let i = 0; i < 21; i++) {
			const response = await app.request(path, { method: "DELETE", headers });
			if (response.status === 429) return;
			expect(response.status).toBe(409);
		}
		throw new Error("Expected a rate limit");
	});

	test("revokes every session and removes the member's records and pending links only", async () => {
		const { app, deps } = makeTestContext();
		const { db, sql } = testDb();
		const email = "reader@example.org";
		const { id } = await resolveAccount(db, {
			provider: "email",
			subject: email,
			primaryKey: deps.config.encryptionPrimaryKey,
			deterministicKey: deps.config.encryptionDeterministicKey,
		});
		const headers = await authHeaders(id);
		const otherSession = await authHeaders(id);
		const { leaderId, membershipId } = await joinAssembly(id);
		const [endorsement] = await db.insert(endorsements)
			.values({ applicantId: id, leaderId }).returning();
		await db.insert(notifications).values([
			{ userId: id, kind: "join_accepted" },
			{ userId: leaderId, kind: "join_requested", data: { membership_id: membershipId } },
			{ userId: leaderId, kind: "endorsement_requested", data: { endorsement_id: endorsement!.id } },
			{ userId: leaderId, kind: "unrelated" },
		]);
		for (const address of [email.toUpperCase(), "other@example.org"]) {
			const response = await app.request("/api/v1/auth/email/start", {
				method: "POST",
				body: JSON.stringify({ return_uri: "davar://auth/callback", email: address }),
			});
			expect(response.status).toBe(200);
		}
		const attempt = {
			provider: "email", returnUri: "davar://auth/callback", expiresAt: new Date(Date.now() + 60000),
		};
		await db.insert(authAttempts).values([
			{ ...attempt, stateDigest: "linked", userId: id },
			{ ...attempt, stateDigest: "legacy", email: await enc(email, deps.config.encryptionPrimaryKey) },
		]);

		expect((await app.request(path, { method: "DELETE", headers })).status).toBe(204);
		for (const session of [headers, otherSession]) {
			expect((await app.request(path, { headers: session })).status).toBe(401);
		}
		expect(await sql`SELECT id FROM users WHERE id = ${id}`).toHaveLength(0);
		expect(await sql`SELECT id FROM sessions`).toHaveLength(0);
		expect(await sql`SELECT id FROM identities`).toHaveLength(0);
		expect(await sql`SELECT id FROM memberships`).toHaveLength(0);
		expect(await sql`SELECT id FROM endorsements`).toHaveLength(0);
		expect(await db.select({ kind: notifications.kind }).from(notifications)).toEqual([{ kind: "unrelated" }]);
		const remaining = await db.select({ email: authAttempts.email }).from(authAttempts);
		expect(remaining).toHaveLength(1);
		expect(await dec(remaining[0]?.email, deps.config.encryptionPrimaryKey)).toBe("other@example.org");
		expect(await sql`SELECT id FROM assemblies WHERE leader_id = ${leaderId}`).toHaveLength(1);
	});
});
