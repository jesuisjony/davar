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

const LEADER_PROFILE = {
	...READER_PROFILE,
	experience: "leader",
};

async function identify(userId: string, subject: string): Promise<void> {
	await resolveAccount(testDb().db, {
		provider: "google",
		subject,
		linkingUserId: userId,
		primaryKey: "test-primary-key-for-davar-server-only-0001",
		deterministicKey: "test-deterministic-key-davar-only-0001",
	});
}

async function reader(): Promise<{ id: string; headers: Record<string, string> }> {
	const id = await createUser();
	await identify(id, `reader-${id}`);
	return { id, headers: await authHeaders(id) };
}

async function leader(): Promise<{ id: string; headers: Record<string, string> }> {
	const id = await createUser({ profile: LEADER_PROFILE, leaderVerified: true });
	await identify(id, `leader-${id}`);
	return { id, headers: await authHeaders(id) };
}

type Actor = { id: string; headers: Record<string, string> };
type App = ReturnType<typeof makeTestContext>["app"];
type Body = Record<string, any>;

async function call(
	app: App,
	path: string,
	actor: Actor | null,
	method = "GET",
	payload?: unknown,
): Promise<{ status: number; body: Body; cache: string | null }> {
	const response = await app.request(`/api/v1${path}`, {
		method,
		headers: actor?.headers,
		body: payload === undefined ? undefined : JSON.stringify(payload),
	});
	const cache = response.headers.get("Cache-Control");
	return { ...(await json<Body>(response)), cache };
}

async function createAssembly(app: App, lead: Actor, payload: Body): Promise<string> {
	const created = await call(app, "/assemblies", lead, "POST", payload);
	expect(created.status).toBe(201);
	return created.body.id;
}

async function decide(app: App, lead: Actor, assemblyId: string, membershipId: string, decision: string) {
	return call(app, `/assemblies/${assemblyId}/memberships/${membershipId}/decision`, lead, "POST", {
		decision,
	});
}

async function join(app: App, actor: Actor, assemblyId: string) {
	return call(app, `/assemblies/${assemblyId}/join`, actor, "POST");
}

async function notificationKinds(app: App, actor: Actor): Promise<string[]> {
	const { body } = await call(app, "/account/notifications", actor);
	return body.notifications.map((item: { kind: string }) => item.kind);
}

async function memberStates(app: App, lead: Actor, assemblyId: string): Promise<Record<string, string>> {
	const { body } = await call(app, `/assemblies/${assemblyId}/members`, lead);
	return Object.fromEntries(
		body.memberships.map((item: { state: string; user: { id: string } }) => [item.user.id, item.state]),
	);
}

async function rivalAssemblies(app: App) {
	const lead = await leader();
	const rival = await leader();
	return {
		lead,
		rival,
		assembly: await createAssembly(app, lead, { name: "Qahal", kind: "online" }),
		other: await createAssembly(app, rival, { name: "Rival", kind: "online" }),
		visitor: await reader(),
	};
}

const MEETING = "https://example.test/meeting";

beforeEach(truncateAll);

describe("assemblies access", () => {
	test("guests and incomplete onboarding are gated", async () => {
		const { app } = makeTestContext();
		const anonymous = await app.request("/api/v1/assemblies?kind=online");
		expect(anonymous.status).toBe(401);
		expect(await anonymous.json()).toEqual({ error: { code: "authentication_required" } });
		const guest = await createUser({ profile: {}, admittedAt: null });
		const gated = await app.request("/api/v1/assemblies?kind=online", {
			headers: await authHeaders(guest),
		});
		expect(gated.status).toBe(403);
		expect(await gated.json()).toEqual({ error: { code: "registered_account_required" } });

		const fresh = await createUser({ profile: {} });
		await identify(fresh, `fresh-${fresh}`);
		const onboarding = await app.request("/api/v1/assemblies?kind=online", {
			headers: await authHeaders(fresh),
		});
		expect(onboarding.status).toBe(403);
		expect(await onboarding.json()).toEqual({ error: { code: "onboarding_required" } });
	});

	test("online index and validation", async () => {
		const { app } = makeTestContext();
		const { headers } = await reader();
		const empty = await app.request("/api/v1/assemblies?kind=online", { headers });
		expect(empty.status).toBe(200);
		expect(await empty.json()).toEqual({ assemblies: [], people: [] });

		const badKind = await app.request("/api/v1/assemblies?kind=remote", { headers });
		expect(badKind.status).toBe(422);
		expect(await badKind.json()).toEqual({ error: { code: "invalid_kind" } });

		const badArea = await app.request("/api/v1/assemblies?kind=in_person", { headers });
		expect(badArea.status).toBe(422);
		expect(await badArea.json()).toEqual({ error: { code: "invalid_area" } });

		for (const radius of ["0", "101", "7.5"]) {
			const badRadius = await app.request(
				`/api/v1/assemblies?kind=in_person&latitude=0&longitude=0&radius_km=${radius}`,
				{ headers },
			);
			expect(badRadius.status).toBe(422);
		}
		const freeRadius = await app.request(
			"/api/v1/assemblies?kind=in_person&latitude=0&longitude=0&radius_km=7",
			{ headers },
		);
		expect(freeRadius.status).toBe(200);
	});
});

describe("assembly discovery parity", () => {
	test("online index returns id order", async () => {
		const { app } = makeTestContext();
		const first = await leader();
		const second = await leader();
		for (const lead of [first, second]) {
			const created = await app.request("/api/v1/assemblies", {
				method: "POST",
				headers: lead.headers,
				body: JSON.stringify({ name: `Online ${lead.id}`, kind: "online" }),
			});
			expect(created.status).toBe(201);
		}
		const { headers } = await reader();
		const response = await app.request("/api/v1/assemblies?kind=online", { headers });
		const body = (await response.json()) as { assemblies: Array<{ id: string }> };
		const ids = body.assemblies.map((item) => item.id);
		expect(ids).toEqual([...ids].sort());
	});

	test("in-person discovery maps leader and meeting fields", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const created = await app.request("/api/v1/assemblies", {
			method: "POST",
			headers: lead.headers,
			body: JSON.stringify({
				name: "Local Qahal",
				kind: "in_person",
				meeting_url: "https://example.test/room",
			}),
		});
		expect(created.status).toBe(201);
		const res = await app.request(
			"/api/v1/assemblies?kind=in_person&latitude=-34.6&longitude=-58.4&radius_km=10",
			{ headers: lead.headers },
		);
		expect(res.status).toBe(200);
		const body = (await res.json()) as {
			assemblies: Array<{
				member_state: string;
				can_manage: boolean;
				meeting_url: string | null;
			}>;
		};
		expect(body.assemblies).toHaveLength(1);
		expect(body.assemblies[0]?.member_state).toBe("member");
		expect(body.assemblies[0]?.can_manage).toBe(true);
		expect(body.assemblies[0]?.meeting_url).toBe("https://example.test/room");
	});

	test("people fallback requires identities and admission", async () => {
		const { app } = makeTestContext();
		const { headers } = await reader();
		const nearOrigin = { ...READER_PROFILE, latitude: 0.05, longitude: 0.05 };
		const noIdentity = await createUser({ profile: nearOrigin, discoverable: true });
		const unadmitted = await createUser({
			profile: nearOrigin,
			discoverable: true,
			admittedAt: null,
		});
		await identify(unadmitted, `unadmitted-${unadmitted}`);
		const admitted = await createUser({ profile: nearOrigin, discoverable: true });
		await identify(admitted, `admitted-${admitted}`);

		const response = await app.request(
			"/api/v1/assemblies?kind=in_person&latitude=0&longitude=0&radius_km=10",
			{ headers },
		);
		expect(response.status).toBe(200);
		const body = (await response.json()) as { people: Array<{ id: string }> };
		const ids = body.people.map((item) => item.id);
		expect(ids).not.toContain(noIdentity);
		expect(ids).not.toContain(unadmitted);
		expect(ids).toContain(admitted);
	});

	test("account carries the active assembly id", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const created = await app.request("/api/v1/assemblies", {
			method: "POST",
			headers: lead.headers,
			body: JSON.stringify({ name: "Qahal", kind: "online" }),
		});
		const assembly = (await created.json()) as { id: string };
		const mine = (await (
			await app.request("/api/v1/account", { headers: lead.headers })
		).json()) as { active_assembly_id: string | null };
		expect(mine.active_assembly_id).toBe(assembly.id);

		const { headers } = await reader();
		const other = (await (
			await app.request("/api/v1/account", { headers })
		).json()) as { active_assembly_id: unknown };
		expect(other.active_assembly_id).toBe(null);
	});

	test("account lists pending requests newest first until cancelled or accepted", async () => {
		const { app } = makeTestContext();
		const create = async (
			lead: { headers: Record<string, string> },
			name: string,
		): Promise<string> =>
			((await (
				await app.request("/api/v1/assemblies", {
					method: "POST",
					headers: lead.headers,
					body: JSON.stringify({ name, kind: "online" }),
				})
			).json()) as { id: string }).id;
		const firstLeader = await leader();
		const first = await create(firstLeader, "First");
		const second = await create(await leader(), "Second");
		const user = await reader();
		const account = async () =>
			(await (await app.request("/api/v1/account", { headers: user.headers })).json()) as {
				active_assembly_id: string | null;
				pending_assembly_ids: string[];
			};
		expect(await account()).toMatchObject({ active_assembly_id: null, pending_assembly_ids: [] });

		for (const id of [first, second]) {
			await app.request(`/api/v1/assemblies/${id}/join`, { method: "POST", headers: user.headers });
		}
		expect((await account()).pending_assembly_ids).toEqual([second, first]);

		await app.request(`/api/v1/assemblies/${second}/leave`, {
			method: "DELETE",
			headers: user.headers,
		});
		expect(await account()).toMatchObject({ active_assembly_id: null, pending_assembly_ids: [first] });

		const { memberships } = (await (
			await app.request(`/api/v1/assemblies/${first}/members`, { headers: firstLeader.headers })
		).json()) as { memberships: Array<{ id: string; state: string }> };
		const pending = memberships.find((item) => item.state === "requested");
		await app.request(`/api/v1/assemblies/${first}/memberships/${pending?.id}/decision`, {
			method: "POST",
			headers: firstLeader.headers,
			body: JSON.stringify({ decision: "accepted" }),
		});
		expect(await account()).toMatchObject({ active_assembly_id: first, pending_assembly_ids: [] });
	});

	test("assembly update validates meeting_url like Rails", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const created = await app.request("/api/v1/assemblies", {
			method: "POST",
			headers: lead.headers,
			body: JSON.stringify({ name: "Qahal", kind: "online" }),
		});
		const assembly = (await created.json()) as { id: string };

		for (const meeting_url of ["not-a-url", "https://"]) {
			const bad = await app.request(`/api/v1/assemblies/${assembly.id}`, {
				method: "PATCH",
				headers: lead.headers,
				body: JSON.stringify({ meeting_url }),
			});
			expect(bad.status).toBe(422);
			expect(await bad.json()).toEqual({
				error: { code: "validation_failed", details: expect.anything() },
			});
		}

		const good = await app.request(`/api/v1/assemblies/${assembly.id}`, {
			method: "PATCH",
			headers: lead.headers,
			body: JSON.stringify({ meeting_url: "https://example.test/room" }),
		});
		expect(good.status).toBe(200);
		expect(((await good.json()) as { meeting_url: unknown }).meeting_url).toBe(
			"https://example.test/room",
		);
	});
});

describe("assembly lifecycle", () => {
	test("creation is policy-gated and reuses the leader location", async () => {
		const { app } = makeTestContext();
		const { headers } = await reader();
		const denied = await app.request("/api/v1/assemblies", {
			method: "POST",
			headers,
			body: JSON.stringify({ name: "Nope", kind: "online" }),
		});
		expect(denied.status).toBe(403);
		expect(await denied.json()).toEqual({ error: { code: "leader_verification_required" } });

		const lead = await leader();
		const created = await app.request("/api/v1/assemblies", {
			method: "POST",
			headers: lead.headers,
			body: JSON.stringify({
				name: "Buenos Aires",
				kind: "in_person",
				city: "Forged",
				latitude: 0,
				longitude: 0,
			}),
		});
		expect(created.status).toBe(201);
		const body = (await created.json()) as {
			city: string;
			member_state: string;
			can_manage: boolean;
			meeting_url: null;
		};
		expect(body.city).toBe("Buenos Aires");
		expect(body.member_state).toBe("member");
		expect(body.can_manage).toBe(true);
		expect(body.meeting_url).toBe(null);
		const located = await call(app, "/assemblies?kind=in_person&latitude=-34.6&longitude=-58.4&radius_km=10", lead);
		expect(located.body.assemblies[0]?.distance_km).toBe(0);

		const second = await app.request("/api/v1/assemblies", {
			method: "POST",
			headers: lead.headers,
			body: JSON.stringify({ name: "Second", kind: "online" }),
		});
		expect(second.status).toBe(409);
		expect(await second.json()).toEqual({ error: { code: "already_member_elsewhere" } });
	});

	test("join, members, decide and leave follow the policy", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const created = await app.request("/api/v1/assemblies", {
			method: "POST",
			headers: lead.headers,
			body: JSON.stringify({ name: "Qahal", kind: "online", meeting_url: "https://example.test/m" }),
		});
		const assembly = (await created.json()) as { id: string };
		const other = await reader();

		const join = await app.request(`/api/v1/assemblies/${assembly.id}/join`, {
			method: "POST",
			headers: other.headers,
		});
		expect(join.status).toBe(200);
		expect(await join.json()).toEqual({
			id: expect.any(String),
			state: "requested",
		});

		const again = await app.request(`/api/v1/assemblies/${assembly.id}/join`, {
			method: "POST",
			headers: other.headers,
		});
		expect((await again.json()) as { state: string }).toMatchObject({ state: "requested" });

		const members = await app.request(`/api/v1/assemblies/${assembly.id}/members`, {
			headers: lead.headers,
		});
		expect(members.status).toBe(200);
		const list = ((await members.json()) as { memberships: Array<{ id: string; state: string; user: { gender: string; age: unknown; contact_url: unknown } }> }).memberships;
		const requested = list.find((item) => item.state === "requested");
		expect(requested?.user.gender).toBe("male");
		// Contact links stay private unless the member opted into visibility,
		// even when they own a Telegram identity.
		const { resolveAccount } = await import("../src/services/accounts.js");
		const { testDb } = await import("./helper.js");
		await resolveAccount(testDb().db, {
			provider: "telegram",
			subject: "telegram-contact-1",
			linkingUserId: other.id,
			primaryKey: "test-primary-key-for-davar-server-only-0001",
			deterministicKey: "test-deterministic-key-davar-only-0001",
		});
		const hidden = (await (
			await app.request(`/api/v1/assemblies/${assembly.id}/members`, {
				headers: lead.headers,
			})
		).json()) as { memberships: Array<{ state: string; user: { contact_url: unknown } }> };
		expect(hidden.memberships.find((item) => item.state === "requested")?.user.contact_url).toBe(
			null,
		);
		const { db } = makeTestContext().deps;
		const { users } = await import("../src/db/schema.js");
		const { eq } = await import("drizzle-orm");
		await db.update(users).set({ contactVisible: true }).where(eq(users.id, other.id));
		const visible = (await (
			await app.request(`/api/v1/assemblies/${assembly.id}/members`, {
				headers: lead.headers,
			})
		).json()) as { memberships: Array<{ state: string; user: { contact_url: unknown } }> };
		expect(
			visible.memberships.find((item) => item.state === "requested")?.user.contact_url,
		).toBe("tg://user?id=telegram-contact-1");

		const stranger = await reader();
		const forbidden = await app.request(`/api/v1/assemblies/${assembly.id}/members`, {
			headers: stranger.headers,
		});
		expect(forbidden.status).toBe(404);

		const decide = await app.request(
			`/api/v1/assemblies/${assembly.id}/memberships/${requested?.id}/decision`,
			{ method: "POST", headers: lead.headers, body: JSON.stringify({ decision: "accepted" }) },
		);
		expect(decide.status).toBe(200);
		expect(await decide.json()).toEqual({ id: requested?.id, state: "member" });

		const badDecision = await app.request(
			`/api/v1/assemblies/${assembly.id}/memberships/${requested?.id}/decision`,
			{ method: "POST", headers: lead.headers, body: JSON.stringify({ decision: "maybe" }) },
		);
		expect(badDecision.status).toBe(422);
		expect(await badDecision.json()).toEqual({ error: { code: "invalid_decision" } });

		const leaderLeave = await app.request(`/api/v1/assemblies/${assembly.id}/leave`, {
			method: "DELETE",
			headers: lead.headers,
		});
		expect(leaderLeave.status).toBe(409);

		const leave = await app.request(`/api/v1/assemblies/${assembly.id}/leave`, {
			method: "DELETE",
			headers: other.headers,
		});
		expect(leave.status).toBe(204);
	});

	test("starting users cannot join and second acceptances conflict", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const one = (await (
			await app.request("/api/v1/assemblies", {
				method: "POST",
				headers: lead.headers,
				body: JSON.stringify({ name: "One", kind: "online" }),
			})
		).json()) as { id: string };

		const starting = await createUser({
			profile: {
				experience: "starting",
				city: "City",
				gender: "male",
				visibility_reviewed: true,
				answers: { "1": true, "3": true },
			},
		});
		await identify(starting, `starting-${starting}`);
		const blocked = await app.request(`/api/v1/assemblies/${one.id}/join`, {
			method: "POST",
			headers: await authHeaders(starting),
		});
		expect(blocked.status).toBe(403);
		expect(await blocked.json()).toEqual({ error: { code: "starting_cannot_join" } });
	});

	test("updates are leader-scoped and ignore location fields", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const created = (await (
			await app.request("/api/v1/assemblies", {
				method: "POST",
				headers: lead.headers,
				body: JSON.stringify({ name: "Original", kind: "online" }),
			})
		).json()) as { id: string };
		const other = await reader();
		const missing = await app.request(`/api/v1/assemblies/${created.id}`, {
			method: "PATCH",
			headers: other.headers,
			body: JSON.stringify({ name: "Hijack" }),
		});
		expect(missing.status).toBe(404);
		const renamed = await app.request(`/api/v1/assemblies/${created.id}`, {
			method: "PATCH",
			headers: lead.headers,
			body: JSON.stringify({ name: "Renamed", kind: "in_person", city: "Nowhere" }),
		});
		expect(renamed.status).toBe(200);
		const body = (await renamed.json()) as { name: string; kind: string; city: null };
		expect(body.name).toBe("Renamed");
		expect(body.kind).toBe("online");
		expect(body.city).toBe(null);
	});

	test("leaders set the founding year and every viewer sees the leader and member count", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const assembly = await createAssembly(app, lead, { name: "Founded", kind: "online" });
		const fresh = await call(app, `/assemblies/${assembly}`, lead);
		expect(fresh.body).toMatchObject({ established_year: null, member_count: 1 });
		expect(typeof fresh.body.leader_name).toBe("string");

		const year = new Date().getUTCFullYear();
		for (const established_year of [1799, year + 1, 2019.5, "2019"]) {
			const rejected = await call(app, `/assemblies/${assembly}`, lead, "PATCH", { established_year });
			expect(rejected.status).toBe(422);
		}
		const founded = await call(app, `/assemblies/${assembly}`, lead, "PATCH", { established_year: 2019 });
		expect(founded.status).toBe(200);
		expect(founded.body.established_year).toBe(2019);

		const renamed = await call(app, `/assemblies/${assembly}`, lead, "PATCH", { name: "Still founded" });
		expect(renamed.body).toMatchObject({ name: "Still founded", established_year: 2019 });

		const visitor = await reader();
		const seen = await call(app, `/assemblies/${assembly}`, visitor);
		expect(seen.body).toMatchObject({
			established_year: 2019,
			leader_name: fresh.body.leader_name,
			member_count: 1,
		});

		const rival = await call(app, `/assemblies/${assembly}`, await leader(), "PATCH", { established_year: 2000 });
		expect(rival.status).toBe(404);

		const cleared = await call(app, `/assemblies/${assembly}`, lead, "PATCH", { established_year: null });
		expect(cleared.body.established_year).toBe(null);
	});

	test("leaders directory filters by name", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const { headers } = await reader();
		const all = await app.request("/api/v1/assemblies/leaders", { headers });
		expect(all.status).toBe(200);
		const leaders = ((await all.json()) as { leaders: Array<{ id: string; name: string }> }).leaders;
		expect(leaders.map((item) => item.id)).toContain(lead.id);
		const filtered = await app.request("/api/v1/assemblies/leaders?q=zzz-no-such-name", {
			headers,
		});
		expect(((await filtered.json()) as { leaders: unknown[] }).leaders).toEqual([]);
		const tooLong = await app.request(`/api/v1/assemblies/leaders?q=${"x".repeat(101)}`, {
			headers,
		});
		expect(tooLong.status).toBe(422);
	});

	test("leader search finds a name beyond the first 100 verified leaders", async () => {
		const { app } = makeTestContext();
		for (let index = 1; index <= 150; index++) {
			await createUser({
				displayName: `Leader ${String(index).padStart(3, "0")}`,
				profile: LEADER_PROFILE,
				leaderVerified: true,
			});
		}
		const { headers } = await reader();
		const found = await app.request("/api/v1/assemblies/leaders?q=leader%20150", { headers });
		expect(found.status).toBe(200);
		const { leaders } = (await found.json()) as { leaders: Array<{ name: string }> };
		expect(leaders.map((item) => item.name)).toEqual(["Leader 150"]);
		const all = await app.request("/api/v1/assemblies/leaders", { headers });
		expect(((await all.json()) as { leaders: unknown[] }).leaders).toHaveLength(100);
	});
});

describe("endorsements", () => {
	test("malformed endorser ids answer 404 like route params", async () => {
		const { app } = makeTestContext();
		const applicant = await createUser({
			profile: { ...READER_PROFILE, experience: "leader" },
		});
		await identify(applicant, `endorser-abc-${applicant}`);
		const headers = await authHeaders(applicant);
		const res = await app.request("/api/v1/endorsements", {
			method: "POST",
			headers,
			body: JSON.stringify({ leader_id: "abc" }),
		});
		expect(res.status).toBe(404);
		expect(await res.json()).toEqual({ error: { code: "not_found" } });
	});

	test("two acceptances verify the applicant and declines need support", async () => {
		const { app } = makeTestContext();
		const applicant = await createUser({
			profile: { ...READER_PROFILE, experience: "leader" },
		});
		await identify(applicant, `applicant-${applicant}`);
		const applicantHeaders = await authHeaders(applicant);
		const first = await leader();
		const second = await leader();

		const invalid = await app.request("/api/v1/endorsements", {
			method: "POST",
			headers: applicantHeaders,
			body: JSON.stringify({ leader_id: applicant }),
		});
		expect(invalid.status).toBe(422);
		expect(await invalid.json()).toEqual({ error: { code: "invalid_endorser" } });

		for (const endorser of [first, second]) {
			const created = await app.request("/api/v1/endorsements", {
				method: "POST",
				headers: applicantHeaders,
				body: JSON.stringify({ leader_id: endorser.id }),
			});
			expect(created.status).toBe(201);
		}
		const third = await leader();
		const capped = await app.request("/api/v1/endorsements", {
			method: "POST",
			headers: applicantHeaders,
			body: JSON.stringify({ leader_id: third.id }),
		});
		expect(capped.status).toBe(409);
		expect(await capped.json()).toEqual({ error: { code: "two_endorsers_maximum" } });

		const index = await app.request("/api/v1/endorsements", { headers: first.headers });
		const items = ((await index.json()) as {
			endorsements: Array<{ id: string; state: string; can_decide: boolean }>;
		}).endorsements;
		expect(items).toHaveLength(1);
		expect(items[0]?.can_decide).toBe(true);

		for (const endorser of [first, second]) {
			const item = (
				(await (
					await app.request("/api/v1/endorsements", { headers: endorser.headers })
				).json()) as { endorsements: Array<{ id: string }> }
			).endorsements[0];
			const accepted = await app.request(`/api/v1/endorsements/${item?.id}`, {
				method: "PATCH",
				headers: endorser.headers,
				body: JSON.stringify({ state: "accepted" }),
			});
			expect(accepted.status).toBe(200);
		}
		const me = await app.request("/api/v1/account", { headers: applicantHeaders });
		expect(((await me.json()) as { leader_verified: boolean }).leader_verified).toBe(true);

		const stranger = await app.request(`/api/v1/endorsements/${items[0]?.id}`, {
			method: "PATCH",
			headers: applicantHeaders,
			body: JSON.stringify({ state: "accepted" }),
		});
		expect(stranger.status).toBe(404);
	});
});

describe("assembly discovery scenarios", () => {
	test("local discovery respects radius, online separation and private meeting details", async () => {
		const { app } = makeTestContext();
		const local = await createAssembly(app, await leader(), {
			name: "Local",
			kind: "in_person",
			meeting_url: MEETING,
		});
		const online = await createAssembly(app, await leader(), { name: "Online", kind: "online" });
		const visitor = await reader();

		const nearby = await call(
			app,
			"/assemblies?kind=in_person&latitude=-34.6&longitude=-58.4&radius_km=10",
			visitor,
		);
		expect(nearby.status).toBe(200);
		expect(nearby.cache).toBe("no-store");
		expect(nearby.body.assemblies.map((item: { id: string }) => item.id)).toEqual([local]);
		expect(nearby.body.assemblies[0].meeting_url).toBe(null);
		expect(nearby.body.assemblies[0].distance_km).toBe(0);

		const far = await call(app, "/assemblies?kind=in_person&latitude=31.8&longitude=35.25&radius_km=100", visitor);
		expect(far.body.assemblies).toEqual([]);

		const remote = await call(app, "/assemblies?kind=online", visitor);
		expect(remote.body.assemblies.map((item: { id: string }) => item.id)).toEqual([online]);
	});

	test("local discovery accepts zero coordinates and rejects malformed areas", async () => {
		const { app } = makeTestContext();
		const visitor = await reader();
		const zero = await call(app, "/assemblies?kind=in_person&latitude=0&longitude=0&radius_km=25", visitor);
		expect(zero.status).toBe(200);
		for (const area of [
			"latitude=91&longitude=0",
			"latitude=0&longitude=181",
			"latitude=NaN&longitude=0",
			"latitude=0&longitude=0&radius_km=0",
			"latitude=&longitude=",
		]) {
			const rejected = await call(app, `/assemblies?kind=in_person&${area}`, visitor);
			expect(rejected.status).toBe(422);
			expect(rejected.body).toEqual({ error: { code: "invalid_area" } });
		}
		const unknown = await call(app, "/assemblies?kind=unknown", visitor);
		expect(unknown.status).toBe(422);
		expect(unknown.body).toEqual({ error: { code: "invalid_kind" } });
	});

	test("nearby people honor discovery, agreement and contact consent", async () => {
		const { app } = makeTestContext();
		const near = { ...READER_PROFILE, latitude: 31.8, longitude: 35.25 };
		const person = async (name: string, options: Parameters<typeof createUser>[0]) => {
			const id = await createUser({ displayName: name, discoverable: true, ...options });
			await identify(id, `${name}-${id}`);
			return id;
		};
		const visible = await person("Visible", { profile: near });
		const contact = await person("Contact", { profile: near, contactVisible: true });
		await resolveAccount(testDb().db, {
			provider: "telegram",
			subject: "990000000001",
			linkingUserId: contact,
			primaryKey: "test-primary-key-for-davar-server-only-0001",
			deterministicKey: "test-deterministic-key-davar-only-0001",
		});
		await person("Disagreed", { profile: { ...near, answers: { ...near.answers, "2": false } } });
		await person("Hidden", { profile: near, discoverable: false });
		await person("Far", { profile: READER_PROFILE });

		const { body } = await call(
			app,
			"/assemblies?kind=in_person&latitude=31.8&longitude=35.25&radius_km=10",
			await reader(),
		);
		const people = body.people as Array<Record<string, unknown>>;
		expect(people.map((item) => item.name).sort()).toEqual(["Contact", "Visible"]);
		expect(people.find((item) => item.id === visible)?.contact_url).toBe(null);
		expect(people.find((item) => item.id === contact)?.contact_url).toBe("tg://user?id=990000000001");
		for (const item of people) {
			expect(Object.keys(item).sort()).toEqual(["area", "contact_url", "id", "name"]);
		}
	});
});

describe("membership scenarios", () => {
	test("ambiguous display names and identities leave membership unchanged", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const assembly = await createAssembly(app, lead, { name: "Qahal", kind: "online" });
		const first = await createUser({ displayName: "Miriam" });
		await testDb().sql`INSERT INTO users (display_name) SELECT NULL FROM generate_series(1, 1000)`;
		const second = await createUser({ displayName: "@MIRIAM" });
		await identify(first, "other_name");
		await identify(second, "second");
		await createUser({ displayName: "Other_Name" });

		for (const username of ["@miriam", "other_name"]) {
			const result = await call(app, `/assemblies/${assembly}/members`, lead, "POST", { username });
			expect(result.status).toBe(409);
			expect(result.body).toEqual({ error: { code: "ambiguous_member" } });
		}
		expect(await memberStates(app, lead, assembly)).toEqual({ [lead.id]: "member" });
	});

	test("a name and identity on one account match once and only the leader gets the badge", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const assembly = await createAssembly(app, lead, { name: "Qahal", kind: "online" });
		const path = `/assemblies/${assembly}/members`;
		const invitee = await createUser({ displayName: "Miriam" });
		await identify(invitee, "miriam");
		expect((await call(app, path, lead, "POST", { username: "@Miriam" })).status).toBe(201);
		const namesake = await reader();
		expect((await call(app, path, lead, "POST", { username: `reader-${namesake.id}` })).status).toBe(201);
		const { body } = await call(app, path, lead);
		expect(body.memberships).toContainEqual(expect.objectContaining({
			is_leader: true,
			user: expect.objectContaining({ id: lead.id, name: "Reader" }),
		}));
		expect(body.memberships).toContainEqual(expect.objectContaining({
			is_leader: false,
			user: expect.objectContaining({ id: namesake.id, name: "Reader" }),
		}));
	});

	test("join retries are idempotent and cancellation can request again", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const assembly = await createAssembly(app, lead, { name: "Qahal", kind: "online" });
		const visitor = await reader();
		const first = await join(app, visitor, assembly);
		const second = await join(app, visitor, assembly);
		expect(first.body).toEqual({ id: expect.any(String), state: "requested" });
		expect(second.body).toEqual(first.body);
		expect(await notificationKinds(app, lead)).toEqual(["join_requested"]);

		const leave = await call(app, `/assemblies/${assembly}/leave`, visitor, "DELETE");
		expect(leave.status).toBe(204);
		expect(await memberStates(app, lead, assembly)).toEqual({ [lead.id]: "member" });

		const again = await join(app, visitor, assembly);
		expect(again.body).toEqual({ id: first.body.id, state: "requested" });
		expect(await memberStates(app, lead, assembly)).toEqual({
			[lead.id]: "member",
			[visitor.id]: "requested",
		});
	});

	test("declined and left members can submit a new request", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const assembly = await createAssembly(app, lead, { name: "Qahal", kind: "online" });
		const declined = await reader();
		const left = await reader();
		const declinedRequest = await join(app, declined, assembly);
		expect((await decide(app, lead, assembly, declinedRequest.body.id, "declined")).status).toBe(200);
		const leftRequest = await join(app, left, assembly);
		expect((await decide(app, lead, assembly, leftRequest.body.id, "accepted")).status).toBe(200);
		expect((await call(app, `/assemblies/${assembly}/leave`, left, "DELETE")).status).toBe(204);

		for (const actor of [declined, left]) {
			const again = await join(app, actor, assembly);
			expect(again.status).toBe(200);
			expect(again.body.state).toBe("requested");
		}
	});

	test("only the leader can decide a pending request and retries do not notify again", async () => {
		const { app } = makeTestContext();
		const { lead, rival, assembly, visitor } = await rivalAssemblies(app);
		const request = await join(app, visitor, assembly);

		const foreign = await decide(app, rival, assembly, request.body.id, "accepted");
		expect(foreign.status).toBe(404);
		expect(foreign.body).toEqual({ error: { code: "not_found" } });

		const accepted = await decide(app, lead, assembly, request.body.id, "accepted");
		expect(accepted.body).toEqual({ id: request.body.id, state: "member" });
		const retry = await decide(app, lead, assembly, request.body.id, "declined");
		expect(retry.status).toBe(409);
		expect(retry.body).toEqual({ error: { code: "request_not_pending" } });
		expect(await memberStates(app, lead, assembly)).toMatchObject({ [visitor.id]: "member" });
		const accepts = (await notificationKinds(app, visitor)).filter((kind) => kind === "join_accepted");
		expect(accepts).toHaveLength(1);
	});

	test("membership decision cannot target a request from another assembly", async () => {
		const { app } = makeTestContext();
		const { lead, rival, assembly, other, visitor } = await rivalAssemblies(app);
		const request = await join(app, visitor, other);

		const crossed = await decide(app, lead, assembly, request.body.id, "accepted");
		expect(crossed.status).toBe(404);
		expect(crossed.body).toEqual({ error: { code: "not_found" } });
		expect((await memberStates(app, rival, other))[visitor.id]).toBe("requested");
	});

	test("a declined request keeps the meeting private and leaves the member list", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const assembly = await createAssembly(app, lead, { name: "Qahal", kind: "online", meeting_url: MEETING });
		const visitor = await reader();
		const request = await join(app, visitor, assembly);
		expect((await decide(app, lead, assembly, request.body.id, "declined")).body.state).toBe("declined");

		const shown = await call(app, `/assemblies/${assembly}`, visitor);
		expect(shown.status).toBe(200);
		expect(shown.body.member_state).toBe("not_member");
		expect(shown.body.meeting_url).toBe(null);
		expect(await memberStates(app, lead, assembly)).toEqual({ [lead.id]: "member" });
	});

	test("leaving revokes meeting access and the active assembly, and a leader cannot leave", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const assembly = await createAssembly(app, lead, { name: "Qahal", kind: "online", meeting_url: MEETING });
		const member = await reader();
		const request = await join(app, member, assembly);
		await decide(app, lead, assembly, request.body.id, "accepted");

		expect((await call(app, `/assemblies/${assembly}`, member)).body.meeting_url).toBe(MEETING);
		expect((await call(app, "/account", member)).body.active_assembly_id).toBe(assembly);

		expect((await call(app, `/assemblies/${assembly}/leave`, member, "DELETE")).status).toBe(204);
		const after = await call(app, `/assemblies/${assembly}`, member);
		expect(after.body.member_state).toBe("not_member");
		expect(after.body.meeting_url).toBe(null);
		expect((await call(app, "/account", member)).body.active_assembly_id).toBe(null);

		const leaderLeave = await call(app, `/assemblies/${assembly}/leave`, lead, "DELETE");
		expect(leaderLeave.status).toBe(409);
		expect(leaderLeave.body).toEqual({ error: { code: "leader_cannot_leave" } });
	});

	test("a member cannot join or be accepted elsewhere", async () => {
		const { app } = makeTestContext();
		const { lead, rival, assembly, other, visitor } = await rivalAssemblies(app);
		const pending = await join(app, visitor, other);
		const request = await join(app, visitor, assembly);
		await decide(app, lead, assembly, request.body.id, "accepted");

		const blocked = await join(app, visitor, other);
		expect(blocked.status).toBe(409);
		expect(blocked.body).toEqual({ error: { code: "already_member_elsewhere" } });
		const accepted = await decide(app, rival, other, pending.body.id, "accepted");
		expect(accepted.status).toBe(409);
		expect(accepted.body).toEqual({ error: { code: "already_member_elsewhere" } });
		expect((await memberStates(app, rival, other))[visitor.id]).toBe("requested");
	});

	test("competing leaders cannot accept the same person into two assemblies", async () => {
		const { app } = makeTestContext();
		const leads = [await leader(), await leader()];
		const visitor = await reader();
		const targets: Array<{ lead: Actor; assembly: string; membership: string }> = [];
		for (const lead of leads) {
			const assembly = await createAssembly(app, lead, { name: "Race", kind: "online" });
			const request = await join(app, visitor, assembly);
			targets.push({ lead, assembly, membership: request.body.id as string });
		}

		const { sql: client } = testDb();
		const ids = targets.map((target) => target.membership);
		let decisions: Promise<Awaited<ReturnType<typeof decide>>[]> = Promise.resolve([]);
		await client.begin(async (gate) => {
			await gate`SELECT id FROM memberships WHERE id IN ${gate(ids)} FOR UPDATE`;
			decisions = Promise.all(
				targets.map(({ lead, assembly, membership }) => decide(app, lead, assembly, membership, "accepted")),
			);
			for (let waiting = 0; waiting < 2; ) {
				await Bun.sleep(5);
				const rows = await client`
					SELECT count(*)::int AS waiting FROM pg_stat_activity
					WHERE datname = current_database() AND wait_event_type = 'Lock'
				`;
				waiting = rows[0]?.waiting ?? 0;
			}
		});
		const outcomes = await decisions;
		expect(outcomes.map((item) => item.status).sort()).toEqual([200, 409]);
		expect(outcomes.find((item) => item.status === 409)?.body).toEqual({
			error: { code: "already_member_elsewhere" },
		});
		const states = await Promise.all(
			targets.map(async ({ lead, assembly }) => (await memberStates(app, lead, assembly))[visitor.id]),
		);
		expect(states.sort()).toEqual(["member", "requested"]);
	});

	test("notifications belong to their recipient", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const bystander = await leader();
		const assembly = await createAssembly(app, lead, { name: "Qahal", kind: "online" });
		const visitor = await reader();
		await join(app, visitor, assembly);

		expect(await notificationKinds(app, bystander)).toEqual([]);
		expect(await notificationKinds(app, lead)).toEqual(["join_requested"]);
		expect(await notificationKinds(app, visitor)).toEqual(["join_requested"]);
	});
});

describe("assembly management scenarios", () => {
	test("management validates a complete HTTPS meeting URL and cannot change location or kind", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const assembly = await createAssembly(app, lead, { name: "Local", kind: "in_person", meeting_url: MEETING });
		for (const meeting_url of ["javascript:alert(1)", "http://example.test", "https://", "https:// bad"]) {
			const rejected = await call(app, `/assemblies/${assembly}`, lead, "PATCH", { meeting_url });
			expect(rejected.status).toBe(422);
			expect(rejected.body.error.code).toBe("validation_failed");
		}

		const edited = await call(app, `/assemblies/${assembly}`, lead, "PATCH", {
			name: "Edited",
			kind: "online",
			city: "Forged",
			latitude: 0,
			longitude: 0,
			meeting_url: "",
		});
		expect(edited.status).toBe(200);
		expect(edited.body).toMatchObject({ name: "Edited", kind: "in_person", city: "Buenos Aires", meeting_url: null });
		const origin = await call(app, "/assemblies?kind=in_person&latitude=0&longitude=0&radius_km=10", lead);
		expect(origin.body.assemblies).toEqual([]);

		const rival = await call(app, `/assemblies/${assembly}`, await leader(), "PATCH", { name: "Other leader" });
		expect(rival.status).toBe(404);
		expect(rival.body).toEqual({ error: { code: "not_found" } });
	});
});

describe("endorsement scenarios", () => {
	async function applicant(): Promise<Actor> {
		const id = await createUser({ profile: LEADER_PROFILE });
		await identify(id, `applicant-${id}`);
		return { id, headers: await authHeaders(id) };
	}

	async function requestEndorsement(app: App, actor: Actor, endorser: Actor) {
		return call(app, "/endorsements", actor, "POST", { leader_id: endorser.id });
	}

	test("two independent endorsements verify a leader and notify the applicant once each", async () => {
		const { app } = makeTestContext();
		const candidate = await applicant();
		const first = await leader();
		const second = await leader();
		const ids = [];
		for (const endorser of [first, second]) {
			ids.push((await requestEndorsement(app, candidate, endorser)).body.id as string);
		}
		const accept = (endorser: Actor, id: string | undefined) =>
			call(app, `/endorsements/${id}`, endorser, "PATCH", { state: "accepted" });
		expect((await accept(first, ids[0])).status).toBe(200);
		expect((await call(app, "/account", candidate)).body.leader_verified).toBe(false);
		expect((await accept(second, ids[1])).status).toBe(200);
		expect((await call(app, "/account", candidate)).body.leader_verified).toBe(true);
		expect(await notificationKinds(app, candidate)).toEqual(["endorsement_accepted", "endorsement_accepted"]);

		const retry = await accept(second, ids[1]);
		expect(retry.status).toBe(409);
		expect(retry.body).toEqual({ error: { code: "request_not_pending" } });
		expect(await notificationKinds(app, candidate)).toHaveLength(2);
	});

	test("endorsement declines require support and non-leaders cannot request verification", async () => {
		const { app } = makeTestContext();
		const candidate = await applicant();
		const endorser = await leader();
		const request = await requestEndorsement(app, candidate, endorser);
		await call(app, `/endorsements/${request.body.id}`, endorser, "PATCH", { state: "declined" });
		const support = await requestEndorsement(app, candidate, await leader());
		expect(support.status).toBe(409);
		expect(support.body).toEqual({ error: { code: "contact_support" } });

		const plain = await requestEndorsement(app, await reader(), endorser);
		expect(plain.status).toBe(403);
		expect(plain.body).toEqual({ error: { code: "onboarding_required" } });

		const unverified = await requestEndorsement(app, await applicant(), await reader());
		expect(unverified.status).toBe(422);
		expect(unverified.body).toEqual({ error: { code: "invalid_endorser" } });
	});

	test("duplicate endorsements, foreign decisions and invalid states do not change verification", async () => {
		const { app } = makeTestContext();
		const candidate = await applicant();
		const endorser = await leader();
		const created = await requestEndorsement(app, candidate, endorser);
		expect(created.status).toBe(201);
		const duplicate = await requestEndorsement(app, candidate, endorser);
		expect(duplicate.status).toBe(409);
		expect(duplicate.body).toEqual({ error: { code: "conflict" } });

		const foreign = await call(app, `/endorsements/${created.body.id}`, await leader(), "PATCH", {
			state: "accepted",
		});
		expect(foreign.status).toBe(404);
		expect(foreign.body).toEqual({ error: { code: "not_found" } });
		const invalid = await call(app, `/endorsements/${created.body.id}`, endorser, "PATCH", { state: "unknown" });
		expect(invalid.status).toBe(422);
		expect(invalid.body).toEqual({ error: { code: "invalid_decision" } });

		const listed = await call(app, "/endorsements", endorser);
		expect(listed.body.endorsements.map((item: { state: string }) => item.state)).toEqual(["requested"]);
		expect((await call(app, "/account", candidate)).body.leader_verified).toBe(false);
	});

	test("leaders can add a person by @username and respect single-assembly membership", async () => {
		const { app } = makeTestContext();
		const lead = await leader();
		const created = (await (
			await app.request("/api/v1/assemblies", {
				method: "POST",
				headers: lead.headers,
				body: JSON.stringify({ name: "Qahal Palermo", kind: "online" }),
			})
		).json()) as { id: string };

		const inviteeId = await createUser({
			displayName: "Miriam",
			profile: {
				experience: "experienced",
				city: "Buenos Aires",
				gender: "female",
				visibility_reviewed: true,
				answers: { "1": true, "2": true, "3": true, "4": true, "5": true, "6": true, "7": true },
			},
		});
		await identify(inviteeId, "miriam_handle");

		const added = await app.request(`/api/v1/assemblies/${created.id}/members`, {
			method: "POST",
			headers: lead.headers,
			body: JSON.stringify({ username: "@miriam_handle" }),
		});
		expect(added.status).toBe(201);
		expect(await added.json()).toMatchObject({ state: "member" });

		const missing = await app.request(`/api/v1/assemblies/${created.id}/members`, {
			method: "POST",
			headers: lead.headers,
			body: JSON.stringify({ username: "@nobody_here" }),
		});
		expect(missing.status).toBe(404);

		const secondLead = await leader();
		const second = (await (
			await app.request("/api/v1/assemblies", {
				method: "POST",
				headers: secondLead.headers,
				body: JSON.stringify({ name: "Qahal Recoleta", kind: "online" }),
			})
		).json()) as { id: string };
		const conflict = await app.request(`/api/v1/assemblies/${second.id}/members`, {
			method: "POST",
			headers: secondLead.headers,
			body: JSON.stringify({ username: "@miriam_handle" }),
		});
		expect(conflict.status).toBe(409);
		expect(await conflict.json()).toEqual({ error: { code: "already_member_elsewhere" } });
	});
});
