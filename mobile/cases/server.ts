import { join } from "node:path";
import type { AnswerFeedback, Assembly, CalendarResponse, MembershipRequest } from "@davar/shared/productContracts";

const dataRoot = join(import.meta.dir, "..", "..", "web", "public", "data");
const capabilities = {
	flags: {
		ai_provider_connections: false,
		ai_shared_openrouter: true,
		assemblies: true,
		commentary: true,
		account_sign_in: true,
	},
	ai: { available: true, shared_openrouter: true, providers: [] },
};

const state: {
	pendingIds: string[];
	palermo: Assembly;
	pendingAssembly: Assembly;
	members: MembershipRequest[];
} = {
	pendingIds: ["pending-1"],
	palermo: {
		id: "palermo",
		name: "Qahal Palermo",
		kind: "in_person",
		city: "Buenos Aires",
		member_state: "member",
		can_manage: true,
		distance_km: 2.4,
		meeting_url: "https://meet.example/qahal-palermo",
		established_year: 2019,
		leader_name: "David",
		member_count: 38,
	},
	pendingAssembly: {
		id: "pending-1",
		name: "Qahal Recoleta",
		kind: "in_person",
		city: "Buenos Aires",
		member_state: "requested",
		can_manage: false,
		distance_km: 4.1,
		meeting_url: null,
		established_year: 2020,
		leader_name: "Yosef",
		member_count: 24,
	},
	members: [
		{
			id: "m-leader",
			is_leader: true,
			state: "member",
			user: { id: "u-leader", name: "David", gender: "male", age: 38, contact_url: null },
		},
		{
			id: "m-rut",
			is_leader: false,
			state: "member",
			user: { id: "u-rut", name: "Rut", gender: "female", age: 31, contact_url: null },
		},
	],
};

function qaAccount() {
	return {
		id: "qa-leader",
		display_name: "David",
		admitted: true,
		onboarding_complete: true,
		leader_verified: true,
		active_assembly_id: "palermo",
		pending_assembly_ids: [...state.pendingIds],
		discoverable: false,
		contact_visible: false,
		consultations_remaining: 3,
		providers: ["email"],
		settings: {},
		settings_version: 1,
		profile: {
			experience: "leader",
			gender: "male",
			city: "Buenos Aires",
			latitude: -34.6,
			longitude: -58.4,
			visibility_reviewed: true,
			answers: { "1": true, "2": true, "3": true, "4": true, "5": true, "6": true, "7": true },
		},
	};
}

let emailRequests = 0;
const server = Bun.serve({
	hostname: "127.0.0.1",
	port: Number(process.env.CASES_PORT ?? 8130),
	async fetch(request) {
		const { pathname } = new URL(request.url);
		if (pathname.endsWith("/calendar/locations"))
			return Response.json({
				cities: [{ city: "Jerusalem", country: "Israel", latitude: 31.78, longitude: 35.22 }],
			});
		if (pathname.endsWith("/calendar/upcoming")) {
			const synced = new Date().toISOString();
			return Response.json({
				schema_version: 1,
				year_start_status: "unresolved",
				generated_at: synced,
				source: {
					name: "Calendar fixture",
					url: null,
					status: "ok",
					last_checked_at: synced,
					last_synced_at: synced,
					stale: false,
					review_count: 0,
					development_fixture: true,
				},
				days: [14, 15].map((date, index) => ({
					civil_date: `2026-12-${date}`,
					biblical: { day: 3 + index, month_id: null, month_ordinal: index ? 10 : null },
					rabbinic: { day: 4 + index, month_id: "tevet", year: 5787 },
					month_status: index ? "confirmed" : "pending",
					confirmation_id: index ? "fixture" : null,
					year_start_status: "unresolved",
					events: [],
				})),
			} satisfies CalendarResponse);
		}
		if (pathname.endsWith("/capabilities")) return Response.json(capabilities);
		if (pathname.endsWith("/auth/providers"))
			return Response.json({
				providers: [
					{ id: "google", available: true },
					{ id: "apple", available: false },
					{ id: "facebook", available: false },
					{ id: "telegram", available: false },
					{ id: "x", available: false },
					{ id: "email", available: true },
				],
			});
		if (pathname.endsWith("/auth/email/start") && request.method === "POST") {
			const { email } = (await request.json()) as { email: string };
			if (++emailRequests !== 1 || email !== "reader@example.com")
				return new Response("Unexpected email request", { status: 400 });
			return Response.json({ email_sent: true });
		}
		if (pathname.endsWith("/auth/guest") && request.method === "POST")
			return Response.json({ token: "case-guest-token" });
		if (pathname.endsWith("/auth/exchange") && request.method === "POST") {
			const { code } = (await request.json()) as { code: string };
			if (code === "qa-meeting") return Response.json({ token: "qa-meeting-session" });
			return Response.json({ token: code === "qa-member" ? "qa-member-session" : "qa-session-token" });
		}
		if (pathname.endsWith("/account/notifications") && request.method === "GET")
			return Response.json({ notifications: [] });
		if (pathname.endsWith("/endorsements") && request.method === "GET")
			return Response.json({ endorsements: [] });
		if (pathname.endsWith("/account") && request.method === "DELETE") {
			const authorization = request.headers.get("authorization");
			if (authorization === "Bearer qa-member-session") return new Response(null, { status: 204 });
			if (authorization === "Bearer qa-session-token")
				return Response.json({ error: { code: "assembly_leader" } }, { status: 409 });
			return new Response(null, { status: 401 });
		}
		if (pathname.endsWith("/account") && request.method === "GET") {
			const authorization = request.headers.get("authorization") ?? "";
			if (authorization === "Bearer qa-meeting-session")
				return Response.json({ ...qaAccount(), id: "qa-meeting", leader_verified: false, active_assembly_id: "meeting", pending_assembly_ids: [] });
			if (authorization === "Bearer qa-member-session")
				return Response.json({ ...qaAccount(), id: "qa-member", leader_verified: false, active_assembly_id: null, pending_assembly_ids: [] });
			return Response.json(
				authorization === "Bearer qa-session-token"
					? qaAccount()
					: { id: "case-guest", providers: [] },
			);
		}
		if (pathname.endsWith("/answer-feedback") && request.method === "POST") {
			const feedback = (await request.json()) as AnswerFeedback;
			if (
				feedback.message_id !== "a1" ||
				feedback.rating !== "down" ||
				feedback.text !== "Explain the source." ||
				feedback.locale !== "en" ||
				feedback.prompt_version !== "case-v1" ||
				!feedback.app_version ||
				!["ios", "android"].includes(feedback.platform)
			) return new Response(null, { status: 400 });
			return Response.json({ ok: true });
		}
		if (pathname.endsWith("/conversations") && request.method === "POST")
			return Response.json({ id: "case-1" });
		if (pathname.endsWith("/conversations") && request.method === "GET")
			return Response.json({
				conversations: [{ id: "case-1", title: "What is the Son of Man?" }],
			});
		if (pathname.endsWith("/conversations/case-1/messages"))
			return new Response(
				'event: delta\ndata: {"text":"Grounded mock commentary answer [1]."}\n\nevent: done\ndata: {}\n\n',
				{ headers: { "Content-Type": "text/event-stream" } },
			);
		if (pathname.endsWith("/conversations/case-1"))
			return Response.json({
				id: "case-1",
				title: "What is the Son of Man?",
				messages: [
					{
						id: "u1",
						role: "user",
						content: "What is the Son of Man?",
						state: "complete",
					},
					{
						id: "a1",
						generation: { prompt_version: "case-v1" },
						role: "assistant",
						content: "Grounded mock commentary answer [1].",
						state: "complete",
						citations: [
							{
								source_id: "shaul:case-note",
								source_url: "https://example.test/case-note",
								revision: "case-v1",
								title: "Case note on Son of Man",
								section_labels: ["Meaning"],
								attribution: "Shaul test fixture",
								excerpt: "Mock excerpt from the cited passage.",
							},
						],
					},
				],
			});
		if (pathname.endsWith("/articles/case-article"))
			return Response.json({
				id: "case-article",
				title: "Case study article",
				attribution: "Shaul test fixture",
				source_url: "https://example.test/case-article",
				locale: "en",
				body: "## Study note\n\nMock article body for Lynkeus verification.",
			});
		if (pathname.endsWith("/articles"))
			return Response.json({
				articles: [
					{
						id: "case-article",
						title: "Case study article",
						attribution: "Shaul test fixture",
						source_url: "https://example.test/case-article",
						locale: "en",
					},
				],
				next_offset: null,
			});
		if (pathname.endsWith("/assemblies") && request.method === "GET")
			return Response.json({
				assemblies: [state.palermo, state.pendingAssembly],
				people: [],
			});
		if (pathname.endsWith("/assemblies/meeting") && request.method === "GET")
			return Response.json({ ...state.palermo, id: "meeting", can_manage: false, meeting_url: "https://meeting.example.test/unavailable" });
		if (pathname.endsWith("/assemblies/palermo") && request.method === "GET")
			return Response.json(state.palermo);
		if (pathname.endsWith("/assemblies/palermo") && request.method === "PATCH") {
			const body = (await request.json()) as {
				name?: string;
				meeting_url?: string | null;
				established_year?: number | null;
			};
			if (body.name !== undefined) state.palermo.name = body.name;
			if (body.meeting_url !== undefined) state.palermo.meeting_url = body.meeting_url;
			if (body.established_year !== undefined)
				state.palermo.established_year = body.established_year;
			return Response.json(state.palermo);
		}
		if (pathname.endsWith("/assemblies/palermo/members") && request.method === "GET")
			return Response.json({ memberships: state.members });
		if (pathname.endsWith("/assemblies/palermo/members") && request.method === "POST") {
			const body = (await request.json()) as { username?: string };
			const clean = (body.username ?? "").replace(/^@+/, "").trim() || "Miriam";
			if (clean === "David") {
				return Response.json({ error: { code: "ambiguous_member" } }, { status: 409 });
			}
			state.members.push({
				id: `m-${state.members.length + 1}`,
				state: "member",
				is_leader: false,
				user: {
					id: `u-${state.members.length + 1}`,
					name: clean,
					gender: null,
					age: null,
					contact_url: null,
				},
			});
			state.palermo.member_count = state.members.length;
			return Response.json(
				{ id: `m-${state.members.length}`, state: "member" },
				{ status: 201 },
			);
		}
		if (pathname.endsWith("/assemblies/pending-1") && request.method === "GET")
			return Response.json(state.pendingAssembly);
		if (pathname.endsWith("/assemblies/pending-1/leave") && request.method === "DELETE") {
			state.pendingIds = [];
			state.pendingAssembly.member_state = "not_member";
			return new Response(null, { status: 204 });
		}
        if (/^\/data\/bym\/[a-z0-9]+\.json$/.test(pathname)) {
            const file = Bun.file(join(import.meta.dir, "../../data/bym/json", pathname.slice("/data/bym/".length)));
            if (await file.exists()) return new Response(file);
        }
        if (pathname.startsWith("/data/")) {
			const file = Bun.file(join(dataRoot, pathname.slice(6)));
			if (await file.exists()) return new Response(file);
		}
		console.log(`cases server: 404 ${request.method} ${pathname}`);
		return new Response("not found", { status: 404 });
	},
});

const owner = Number(process.env.CASES_OWNER);
if (owner)
	setInterval(() => {
		try {
			process.kill(owner, 0);
		} catch {
			server.stop(true);
			process.exit(0);
		}
	}, 500);

if (process.env.CASES_READY)
	await Bun.write(process.env.CASES_READY, `${process.pid}\n`);
console.log(`cases server: ${server.url}`);
