import { beforeEach, describe, expect, test } from "bun:test";
import { testDb } from "./helper.js";
import {
	authHeaders,
	createUser,
	json,
	makeTestContext,
	READER_PROFILE,
	truncateAll,
} from "./helper.js";
import { resolveAccount } from "../src/services/accounts.js";
import { accessCodeDigest } from "../src/services/admissions.js";
import { accessCodes } from "../src/db/schema.js";

beforeEach(truncateAll);

type Body = Record<string, any>;
const DAY = 24 * 60 * 60 * 1000;

async function seedCode(
	code: string,
	values: { expiresAt?: Date; revokedAt?: Date; uses?: number; maxUses?: number } = {},
): Promise<void> {
	await testDb()
		.db.insert(accessCodes)
		.values({
			codeDigest: await accessCodeDigest(code),
			expiresAt: values.expiresAt ?? new Date(Date.now() + DAY),
			revokedAt: values.revokedAt ?? null,
			uses: values.uses ?? 0,
			maxUses: values.maxUses ?? 1,
		});
}

async function send(
	userId: string,
	path: string,
	method = "GET",
	payload?: unknown,
): Promise<{ status: number; body: Body }> {
	const { app } = makeTestContext();
	return json<Body>(
		await app.request(`/api/v1${path}`, {
			method,
			headers: await authHeaders(userId),
			body: payload === undefined ? undefined : JSON.stringify(payload),
		}),
	);
}

async function identifiedUser(
	profile: Record<string, unknown> = READER_PROFILE,
	admitted = true,
): Promise<string> {
	const userId = await createUser({
		profile,
		admittedAt: admitted ? new Date() : null,
	});
	await resolveAccount(testDb().db, {
		provider: "google",
		subject: `subject-${userId}`,
		linkingUserId: userId,
		primaryKey: "test-primary-key-for-davar-server-only-0001",
		deterministicKey: "test-deterministic-key-davar-only-0001",
	});
	return userId;
}

describe("account", () => {
	test("name feedback excludes self, normalizes spelling and returns no profile", async () => {
		const owner = await identifiedUser();
		const other = await identifiedUser();
		const path = "/account/name-availability";
		const query = { display_name: " @Sample Reader " };
		expect((await send(owner, "/account", "PATCH", { display_name: "sample reader" })).status).toBe(200);
		expect((await send(owner, path, "POST", query)).body).toEqual({ available: true });
		expect((await send(other, path, "POST", query)).body).toEqual({ available: false });
		expect((await send(await identifiedUser({}, false), path, "POST", query)).status).toBe(403);
	});

	test("shows the account shape and never caches", async () => {
		const { app } = makeTestContext();
		const userId = await identifiedUser();
		const res = await app.request("/api/v1/account", {
			headers: await authHeaders(userId),
		});
		expect(res.status).toBe(200);
		expect(res.headers.get("Cache-Control")).toBe("no-store");
		const body = (await res.json()) as Record<string, unknown>;
		expect(Object.keys(body).sort()).toEqual(
			[
				"active_assembly_id",
				"admitted",
				"consultations_remaining",
				"contact_visible",
				"discoverable",
				"display_name",
				"id",
				"leader_verified",
				"onboarding_complete",
				"pending_assembly_ids",
				"profile",
				"providers",
				"settings",
				"settings_version",
			].sort(),
		);
		expect(body.providers).toEqual(["google"]);
		expect(body.onboarding_complete).toBe(true);
		expect(body.consultations_remaining).toBe(1);
	});

	test("assemblies require admission and verified flags cannot be self-granted", async () => {
		const { app } = makeTestContext();
		const userId = await identifiedUser(READER_PROFILE, false);
		const headers = await authHeaders(userId);
		const gated = await app.request("/api/v1/assemblies?kind=online", { headers });
		expect(gated.status).toBe(403);
		expect(await gated.json()).toEqual({ error: { code: "admission_required" } });

		const patch = await app.request("/api/v1/account", {
			method: "PATCH",
			headers,
			body: JSON.stringify({ leader_verified: true, display_name: "Renamed" }),
		});
		expect(patch.status).toBe(200);
		const body = (await patch.json()) as { leader_verified: boolean; display_name: string };
		expect(body.leader_verified).toBe(false);
		expect(body.display_name).toBe("Renamed");
	});

	test("profile updates enforce domain rules", async () => {
		const { app } = makeTestContext();
		const userId = await identifiedUser();
		const headers = await authHeaders(userId);
		const cases: Array<[Record<string, unknown>, string]> = [
			[{ profile: { gender: "female", experience: "leader" } }, "female_leader_forbidden"],
			[{ profile: { answers: { "1": "yes" } } }, "invalid_answers"],
			[{ profile: { gender: "other" } }, "invalid_gender"],
			[{ profile: { experience: "novice" } }, "invalid_experience"],
			[{ contact_visible: true }, "telegram_contact_required"],
		];
		for (const [payload, code] of cases) {
			const res = await app.request("/api/v1/account", {
				method: "PATCH",
				headers,
				body: JSON.stringify(payload),
			});
			expect(res.status).toBe(422);
			expect(await res.json()).toEqual({ error: { code } });
		}
	});

	test("birth dates are validated like Rails AccountProfile", async () => {
		const { app } = makeTestContext();
		const userId = await identifiedUser();
		const headers = await authHeaders(userId);
		const invalid = await app.request("/api/v1/account", {
			method: "PATCH",
			headers,
			body: JSON.stringify({ profile: { birth_date: "not-a-date" } }),
		});
		expect(invalid.status).toBe(200);
		expect(
			((await invalid.json()) as { profile: Record<string, unknown> }).profile.birth_date,
		).toBe(null);

		const valid = await app.request("/api/v1/account", {
			method: "PATCH",
			headers,
			body: JSON.stringify({ profile: { birth_date: "1990-05-20" } }),
		});
		expect(
			((await valid.json()) as { profile: Record<string, unknown> }).profile.birth_date,
		).toBe("1990-05-20");
	});

	test("French readers can save Interlinear and reload it from their account", async () => {
		const { app } = makeTestContext();
		const headers = await authHeaders(await identifiedUser());
		const settings = { language: "fr", interlinear: true };
		const saved = await app.request("/api/v1/account/settings", {
			method: "PATCH",
			headers,
			body: JSON.stringify({ settings, version: 0 }),
		});
		expect(saved.status).toBe(200);
		const account = await app.request("/api/v1/account", { headers });
		expect(await account.json()).toMatchObject({ settings });
	});

	test("settings keep versions and text-mode dependencies", async () => {
		const { app } = makeTestContext();
		const userId = await identifiedUser();
		const headers = await authHeaders(userId);
		const first = await app.request("/api/v1/account/settings", {
			method: "PATCH",
			headers,
			body: JSON.stringify({ settings: { language: "he" }, version: 0 }),
		});
		expect(first.status).toBe(200);
		expect(((await first.json()) as { settings_version: number }).settings_version).toBe(1);

		const stale = await app.request("/api/v1/account/settings", {
			method: "PATCH",
			headers,
			body: JSON.stringify({ settings: { language: "es" }, version: 0 }),
		});
		expect(stale.status).toBe(409);
		expect(await stale.json()).toEqual({ error: { code: "settings_conflict" } });

		const invalid = await app.request("/api/v1/account/settings", {
			method: "PATCH",
			headers,
			body: JSON.stringify({ settings: { language: "invalid" }, version: 1 }),
		});
		expect(invalid.status).toBe(422);

		const modes = await app.request("/api/v1/account/settings", {
			method: "PATCH",
			headers,
			body: JSON.stringify({
				settings: { translationOnly: true, showFullChapter: true, seferMode: true },
				version: 1,
			}),
		});
		expect(modes.status).toBe(200);
		const second = await app.request("/api/v1/account/settings", {
			method: "PATCH",
			headers,
			body: JSON.stringify({ settings: { hebrewOnly: true }, version: 2 }),
		});
		const body = (await second.json()) as { settings: Record<string, boolean> };
		expect(body.settings.translationOnly).toBe(false);
	});

	test("admission codes are bounded and idempotent", async () => {
		const config = makeTestContext().deps.config;
		await testDb()
			.db.insert(accessCodes)
			.values({
				codeDigest: await accessCodeDigest("test-code"),
				expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
				maxUses: 1,
			});
		const { app } = makeTestContext();
		const first = await createUser({ profile: READER_PROFILE, admittedAt: null });
		await resolveAccount(testDb().db, {
			provider: "google",
			subject: "first-subject",
			linkingUserId: first,
			primaryKey: config.encryptionPrimaryKey,
			deterministicKey: config.encryptionDeterministicKey,
		});
		const headers = await authHeaders(first);
		const redeem = await app.request("/api/v1/account/admission", {
			method: "POST",
			headers,
			body: JSON.stringify({ code: "testcode" }),
		});
		expect(redeem.status).toBe(200);
		expect(((await redeem.json()) as { admitted: boolean }).admitted).toBe(true);
		const again = await app.request("/api/v1/account/admission", {
			method: "POST",
			headers,
			body: JSON.stringify({ code: "testcode" }),
		});
		expect(again.status).toBe(200);

		const second = await createUser({ profile: READER_PROFILE, admittedAt: null });
		await resolveAccount(testDb().db, {
			provider: "google",
			subject: "second-subject",
			linkingUserId: second,
			primaryKey: config.encryptionPrimaryKey,
			deterministicKey: config.encryptionDeterministicKey,
		});
		const denied = await app.request("/api/v1/account/admission", {
			method: "POST",
			headers: await authHeaders(second),
			body: JSON.stringify({ code: "testcode" }),
		});
		expect(denied.status).toBe(403);
		expect(await denied.json()).toEqual({ error: { code: "invalid_code" } });
	});

	test("notification permission can only be revoked", async () => {
		const { app } = makeTestContext();
		const userId = await identifiedUser();
		const headers = await authHeaders(userId);
		const grant = await app.request("/api/v1/account/notification_preferences", {
			method: "PATCH",
			headers,
			body: JSON.stringify({ enabled: true }),
		});
		expect(grant.status).toBe(422);
		expect(await grant.json()).toEqual({
			error: { code: "notification_authorization_required" },
		});
		const revoke = await app.request("/api/v1/account/notification_preferences", {
			method: "PATCH",
			headers,
			body: JSON.stringify({ enabled: false }),
		});
		expect(revoke.status).toBe(200);
		expect(((await revoke.json()) as { settings: Record<string, boolean> }).settings.telegram_notifications).toBe(
			false,
		);
	});

	test("notifications list the latest entries", async () => {
		const { app } = makeTestContext();
		const userId = await identifiedUser();
		const headers = await authHeaders(userId);
		const res = await app.request("/api/v1/account/notifications", { headers });
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ notifications: [] });
	});

	test("guest accounts cannot reach assembly-gated cities", async () => {
		const { app } = makeTestContext();
		const guest = await createUser({ profile: {}, admittedAt: null });
		const res = await app.request("/api/v1/cities?q=Buenos", {
			headers: await authHeaders(guest),
		});
		expect(res.status).toBe(403);
		expect(await res.json()).toEqual({ error: { code: "registered_account_required" } });
	});

	test("sandbox cities resolve into signed profile locations", async () => {
		const { app, deps } = makeTestContext();
		deps.env = {
			...deps.env,
			DAVAR_DEV_SANDBOX: "1",
			NODE_ENV: "development",
		} as NodeJS.ProcessEnv;
		const userId = await identifiedUser();
		const headers = await authHeaders(userId);
		const search = await app.request("/api/v1/cities?q=Buenos", { headers });
		expect(search.status).toBe(200);
		const { cities } = (await search.json()) as {
			cities: Array<{ city: string; selection: string }>;
		};
		expect(cities.length).toBeGreaterThan(0);
		const update = await app.request("/api/v1/account/city", {
			method: "PATCH",
			headers,
			body: JSON.stringify({ selection: cities[0]?.selection }),
		});
		expect(update.status).toBe(200);
		expect(await update.json()).toEqual({ city: "Buenos Aires" });

		const tampered = await app.request("/api/v1/account/city", {
			method: "PATCH",
			headers,
			body: JSON.stringify({ selection: "broken.token" }),
		});
		expect(tampered.status).toBe(422);
		expect(await tampered.json()).toEqual({ error: { code: "invalid_city_selection" } });
		const { status } = await json<unknown>(
			await app.request("/api/v1/cities?q=x", { headers }),
		);
		expect(status).toBe(422);
	});

	test("admission normalizes the code and consumes it once per account", async () => {
		await seedCode("1234567", { maxUses: 2 });
		const first = await identifiedUser({}, false);
		for (let attempt = 0; attempt < 2; attempt++) {
			const redeemed = await send(first, "/account/admission", "POST", { code: " 123-4567 " });
			expect(redeemed.status).toBe(200);
			expect(redeemed.body.admitted).toBe(true);
			expect(redeemed.body.onboarding_complete).toBe(false);
		}
		const second = await identifiedUser({}, false);
		expect((await send(second, "/account/admission", "POST", { code: "1234567" })).status).toBe(200);
		const third = await identifiedUser({}, false);
		expect((await send(third, "/account/admission", "POST", { code: "1234567" })).status).toBe(403);
	});

	test("invalid, expired, revoked and exhausted invitations do not admit an account", async () => {
		await seedCode("EXPIRED", { expiresAt: new Date(Date.now() - 1000) });
		await seedCode("REVOKED", { revokedAt: new Date() });
		await seedCode("EXHAUSTED", { uses: 1, maxUses: 1 });
		const userId = await identifiedUser({}, false);
		for (const code of ["WRONG01", "EXPIRED", "REVOKED", "EXHAUSTED", "", null]) {
			const rejected = await send(userId, "/account/admission", "POST", { code });
			expect(rejected.status).toBe(403);
			expect(rejected.body).toEqual({ error: { code: "invalid_code" } });
			expect((await send(userId, "/account")).body.admitted).toBe(false);
		}
	});

	test("seven-digit invitations retain leading zeroes across repeated redemption", async () => {
		await seedCode("0000427", { maxUses: 2 });
		const first = await identifiedUser({}, false);
		for (let attempt = 0; attempt < 2; attempt++) {
			const redeemed = await send(first, "/account/admission", "POST", { code: "0000427" });
			expect(redeemed.status).toBe(200);
			expect(redeemed.body.admitted).toBe(true);
		}
		const stripped = await identifiedUser({}, false);
		expect((await send(stripped, "/account/admission", "POST", { code: "427" })).status).toBe(403);
		expect((await send(stripped, "/account/admission", "POST", { code: "0000427" })).status).toBe(200);
	});

	test("a false profile payload preserves the profile while updating account attributes", async () => {
		const userId = await identifiedUser();
		const before = (await send(userId, "/account")).body.profile;
		const updated = await send(userId, "/account", "PATCH", {
			profile: false,
			display_name: "Updated Reader",
		});
		expect(updated.status).toBe(200);
		expect(updated.body.display_name).toBe("Updated Reader");
		expect(updated.body.profile).toEqual(before);
	});

	test("onboarding saves a negative answer and resumes before city and visibility", async () => {
		const { app, deps } = makeTestContext();
		deps.env = { ...deps.env, DAVAR_DEV_SANDBOX: "1", NODE_ENV: "development" } as NodeJS.ProcessEnv;
		const userId = await identifiedUser({});
		const headers = await authHeaders(userId);
		const patch = async (payload: unknown) =>
			json<Body>(await app.request("/api/v1/account", { method: "PATCH", headers, body: JSON.stringify(payload) }));

		expect((await patch({ profile: { experience: "experienced" } })).status).toBe(200);
		const answers = Object.fromEntries(["1", "2", "3", "4", "5", "6", "7"].map((key) => [key, key !== "2"]));
		const answered = await patch({ display_name: "QA reader", profile: { answers, gender: "female" } });
		expect(answered.status).toBe(200);
		expect(answered.body.onboarding_complete).toBe(false);
		expect(answered.body.profile.answers["2"]).toBe(false);

		const search = await json<Body>(await app.request("/api/v1/cities?q=Buenos", { headers }));
		const located = await app.request("/api/v1/account/city", {
			method: "PATCH",
			headers,
			body: JSON.stringify({ selection: search.body.cities[0].selection }),
		});
		expect(located.status).toBe(200);
		const reviewed = await patch({ profile: { visibility_reviewed: true } });
		expect(reviewed.body.onboarding_complete).toBe(true);
		expect(reviewed.body.profile).toMatchObject({ experience: "experienced", gender: "female", city: "Buenos Aires" });
		expect(reviewed.body.discoverable).toBe(false);
		expect(reviewed.body.contact_visible).toBe(false);
	});

	test("profile cannot forge admission, leader verification or city coordinates", async () => {
		const { city, latitude, longitude, ...unlocated } = READER_PROFILE;
		const userId = await identifiedUser(unlocated, false);
		const forged = await send(userId, "/account", "PATCH", {
			admitted: true,
			leader_verified: true,
			profile: { city: "Forged", latitude: 0, longitude: 0 },
		});
		expect(forged.status).toBe(200);
		expect(forged.body.admitted).toBe(false);
		expect(forged.body.leader_verified).toBe(false);
		expect(forged.body.profile.city).toBeUndefined();
		expect(forged.body.profile.latitude).toBeUndefined();
		expect(forged.body.profile.longitude).toBeUndefined();
		expect(forged.body.onboarding_complete).toBe(false);
	});
});
