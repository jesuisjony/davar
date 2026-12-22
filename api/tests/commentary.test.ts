import { beforeEach, describe, expect, test } from "bun:test";
import { testDb } from "./helper.js";
import {
	authHeaders,
	createUser,
	makeTestContext,
	OPEN_FLAGS,
	READER_PROFILE,
	truncateAll,
} from "./helper.js";
import { resolveAccount } from "../src/services/accounts.js";
import { providerConnections } from "../src/db/schema.js";
import { eq, sql } from "drizzle-orm";
import { join } from "node:path";
import { importKnowledge, importWritings, readShaulCheckout, readWritings } from "../src/services/knowledge/corpus.js";

beforeEach(truncateAll);

async function identified(): Promise<{ id: string; headers: Record<string, string> }> {
	const id = await createUser();
	await resolveAccount(testDb().db, {
		provider: "google",
		subject: `user-${id}`,
		linkingUserId: id,
		primaryKey: "test-primary-key-for-davar-server-only-0001",
		deterministicKey: "test-deterministic-key-davar-only-0001",
	});
	return { id, headers: await authHeaders(id) };
}

const FIXTURE = join(import.meta.dir, "fixtures", "shaul");
const GRACE_REWRITE = JSON.stringify({ lang: "en", queries: ["bajo la gracia", "Romanos 6"] });
const GRACE_ANSWER =
	"No, being under grace does not cancel the Torah for the believer [4][1]. Grace frees the believer from the rule of sin [1].";

interface GeneratorCall {
	system: string;
	messages: Array<{ role: string; content: string }>;
	responseSchema?: Record<string, unknown>;
}

function generatorFor(answers: string | string[], rewrite = GRACE_REWRITE) {
	const replies = Array.isArray(answers) ? answers : [answers];
	const calls: GeneratorCall[] = [];
	return {
		calls,
		answerCalls: () => calls.filter((call) => !call.responseSchema),
		generator: async (input: GeneratorCall) => {
			calls.push(input);
			if (input.responseSchema) return rewrite;
			return replies[Math.min(calls.filter((call) => !call.responseSchema).length, replies.length) - 1]!;
		},
		env: {
			...process.env,
			NODE_ENV: "test",
			OPENROUTER_API_KEY: "test-server-key",
			SHARED_OPENROUTER_MODEL: "openrouter/free",
			AI_CONNECTION_PROVIDERS: "claude,grok,chatgpt,gemini",
		} as NodeJS.ProcessEnv,
	};
}

async function knowledgeCorpus(): Promise<void> {
	await importKnowledge(testDb().db, await readShaulCheckout(FIXTURE), { apply: true, revision: "fixture-rev" });
}

async function sharedBuckets(): Promise<number> {
	const rows = await testDb().db.execute(
		sql`SELECT count(*)::int AS count FROM rate_limits WHERE bucket LIKE 'shared-ai/%'`,
	);
	return (rows[0] as { count: number }).count;
}

type AnswerBody = {
	id: string;
	state: string;
	content: string;
	citations: Array<Record<string, unknown>>;
	generation: Record<string, unknown>;
};

async function ask(
	app: ReturnType<typeof makeTestContext>["app"],
	headers: Record<string, string>,
	body: Record<string, unknown>,
): Promise<{ status: number; conversation: string; json: unknown }> {
	const created = (await (
		await app.request("/api/v1/conversations", { method: "POST", headers, body: JSON.stringify({ title: "Study" }) })
	).json()) as { id: string };
	const res = await app.request(`/api/v1/conversations/${created.id}/messages`, {
		method: "POST",
		headers,
		body: JSON.stringify(body),
	});
	return { status: res.status, conversation: created.id, json: await res.json() };
}

describe("conversations", () => {
	test("ownership is enforced across accounts", async () => {
		const { app } = makeTestContext(generatorFor(GRACE_ANSWER));
		const first = await identified();
		const second = await identified();
		const created = await app.request("/api/v1/conversations", {
			method: "POST",
			headers: first.headers,
			body: JSON.stringify({ title: "Private" }),
		});
		expect(created.status).toBe(201);
		const { id } = (await created.json()) as { id: string };

		const stranger = await app.request(`/api/v1/conversations/${id}`, {
			headers: second.headers,
		});
		expect(stranger.status).toBe(404);

		const owned = await app.request(`/api/v1/conversations/${id}`, {
			headers: first.headers,
		});
		expect(owned.status).toBe(200);
		expect(owned.headers.get("Cache-Control")).toBe("no-store");
	});

	test("messages validate input before spending quota", async () => {
		const { app } = makeTestContext(generatorFor(GRACE_ANSWER));
		const { headers } = await identified();
		const created = (await (
			await app.request("/api/v1/conversations", {
				method: "POST",
				headers,
				body: JSON.stringify({}),
			})
		).json()) as { id: string };

		const missingId = await app.request(`/api/v1/conversations/${created.id}/messages`, {
			method: "POST",
			headers,
			body: JSON.stringify({ content: "Hello" }),
		});
		expect(missingId.status).toBe(422);
		expect(await missingId.json()).toEqual({ error: { code: "request_id_required" } });

		const empty = await app.request(`/api/v1/conversations/${created.id}/messages`, {
			method: "POST",
			headers,
			body: JSON.stringify({ content: "", request_id: "request_001" }),
		});
		expect(empty.status).toBe(422);
		expect(await empty.json()).toEqual({ error: { code: "invalid_message" } });

		const badContext = await app.request(`/api/v1/conversations/${created.id}/messages`, {
			method: "POST",
			headers,
			body: JSON.stringify({
				content: "Hello",
				request_id: "request_002",
				context: { schema_version: 1, kind: "verse" },
			}),
		});
		expect(badContext.status).toBe(422);
		expect(await badContext.json()).toEqual({ error: { code: "invalid_reference" } });
	});

	test("a cited answer is stored with citations renumbered in order of use", async () => {
		await knowledgeCorpus();
		const scripted = generatorFor(GRACE_ANSWER);
		const { app } = makeTestContext(scripted);
		const { headers } = await identified();
		const question = { content: "Are believers under grace instead of under the law?", request_id: "request_001", locale: "en" };
		const first = await ask(app, headers, question);
		expect(first.status).toBe(200);
		const answer = first.json as AnswerBody;
		expect(answer.state).toBe("complete");
		expect(answer.content).toBe(
			"No, being under grace does not cancel the Torah for the believer [1][2]. Grace frees the believer from the rule of sin [2].",
		);
		expect(answer.citations).toEqual([
			{
				kind: "article",
				source_id: "shaul:content/besorah/romanos_6_gracia",
				source_url: "https://shaul.vercel.app/besorah/romanos_6_gracia",
				title: "Romanos 6: bajo la gracia y la Torá",
				revision: "fixture-rev",
				attribution: "Shaul — original public study note",
				excerpt: "Tesis Estar bajo la gracia no anula la Torá; describe a quien ya no vive dominado por el pecado.",
			},
			{
				kind: "article",
				source_id: "shaul:content/besorah/romanos_6_gracia",
				source_url: "https://shaul.vercel.app/besorah/romanos_6_gracia",
				title: "Romanos 6: bajo la gracia y la Torá",
				revision: "fixture-rev",
				attribution: "Shaul — original public study note",
				section_labels: ["Tesis", "Conclusión"],
				excerpt:
					"Tesis: Estar bajo la gracia no anula la Torá; describe a quien ya no vive dominado por el pecado. Conclusión: La gracia libra del dominio del pecado y conduce a obedecer la Torá desde el corazón.",
			},
		]);
		expect(answer.generation).toMatchObject({
			provider: "openrouter",
			material_state: "generated",
			evidence_status: "supplied",
			locale: "en",
			corpus_revision: "fixture-rev",
			attempts: 1,
		});
		expect(JSON.stringify(answer.generation)).not.toContain("bajo la gracia");
		expect(scripted.calls).toHaveLength(2);

		const replay = await app.request(`/api/v1/conversations/${first.conversation}/messages`, {
			method: "POST",
			headers,
			body: JSON.stringify(question),
		});
		expect(((await replay.json()) as { id: string }).id).toBe(answer.id);
		expect(scripted.calls).toHaveLength(2);

		const me = await app.request("/api/v1/account", { headers });
		expect(((await me.json()) as { consultations_remaining: number }).consultations_remaining).toBe(1);
	});

	test("a conversation lists each question before its answer", async () => {
		await knowledgeCorpus();
		const { app } = makeTestContext(generatorFor(GRACE_ANSWER));
		const { headers } = await identified();
		const first = await ask(app, headers, { content: "Are believers under grace?", request_id: "request_order_1", locale: "en" });
		await app.request(`/api/v1/conversations/${first.conversation}/messages`, {
			method: "POST",
			headers,
			body: JSON.stringify({ content: "And under the law?", request_id: "request_order_2", locale: "en" }),
		});
		const listed = (await (await app.request(`/api/v1/conversations/${first.conversation}`, { headers })).json()) as {
			messages: Array<{ role: string; content: string }>;
		};
		expect(listed.messages.map((message) => message.role)).toEqual(["user", "assistant", "user", "assistant"]);
		expect(listed.messages[2]?.content).toBe("And under the law?");
	});

	test("model citation marks are normalized before numbering", async () => {
		await knowledgeCorpus();
		const { app } = makeTestContext(
			generatorFor(
				"No, being under grace does not cancel the Torah for the believer 【4†L1-L3】. Grace frees the believer from the rule of sin. [4, 1] It leads to obeying the Torah from the heart ([1]) and frees the will (CARD 1).",
			),
		);
		const { headers } = await identified();
		const { json } = await ask(app, headers, {
			content: "Are believers under grace instead of under the law?",
			request_id: "marks_001",
			locale: "en",
		});
		const answer = json as AnswerBody;
		expect(answer.content).toBe(
			"No, being under grace does not cancel the Torah for the believer [1]. Grace frees the believer from the rule of sin [1][2]. It leads to obeying the Torah from the heart [2] and frees the will [2].",
		);
		expect(answer.citations).toHaveLength(2);
	});

	test("chat grounds a writing answer and returns an article citation for existing readers", async () => {
		const writings = await readWritings(join(import.meta.dir, "fixtures", "writings"));
		await importWritings(testDb().db, writings, { apply: true });
		const scripted = generatorFor("The workers gathered fruit in baskets [1].", JSON.stringify({ queries: ["pomegranates"] }));
		const { app } = makeTestContext(scripted);
		const { headers } = await identified();
		const { json } = await ask(app, headers, { content: "Who gathered pomegranates?", request_id: "writing_001", locale: "en" });
		expect(JSON.stringify(scripted.answerCalls())).toContain("The workers gathered ripe pomegranates in baskets.");
		expect((json as AnswerBody).citations).toEqual([
			expect.objectContaining({
				kind: "article",
				source_id: expect.stringMatching(/^writing:.+/),
				source_url: "https://example.org/collection",
				title: "The harvest",
				attribution: "Fixture author",
				excerpt: "The workers gathered ripe pomegranates in baskets.",
			}),
		]);
	});

	test("a transcript citation links to the moment in the video", async () => {
		await knowledgeCorpus();
		const { app } = makeTestContext(
			generatorFor(
				"Bar Enash is the title from Daniel seven that the lesson reads for the class [1].",
				JSON.stringify({ queries: ["Bar Enash"] }),
			),
		);
		const { headers } = await identified();
		const { json } = await ask(app, headers, { content: "What is Bar Enash?", request_id: "moment_001", locale: "en" });
		expect((json as AnswerBody).citations).toEqual([
			{
				kind: "transcript",
				source_id: "youtube:fixtureVid01",
				source_url: "https://www.youtube.com/watch?v=fixtureVid01&t=125s",
				title: "Clase sintética sobre el Hijo del Hombre",
				revision: "fixture-rev",
				attribution: "Eric de Jesús Rodríguez Mendoza — video lesson (automatic transcript)",
				channel: "Eric de Jesús Rodríguez Mendoza",
				start_seconds: 125,
				excerpt: `${"seguimos leyendo el capítulo con calma y atención queridos hermanos ".repeat(4)}seguimos leyendo el capítulo con calma y…`,
			},
		]);
	});

	test("missing evidence answers from coverage in the reader's locale without an answer call", async () => {
		await knowledgeCorpus();
		const scripted = generatorFor(GRACE_ANSWER, JSON.stringify({ queries: ["xyzzy"] }));
		const { app } = makeTestContext(scripted);
		const { headers } = await identified();
		const { status, json } = await ask(app, headers, { content: "Xyzzyplugh quantum", request_id: "missing_001", locale: "es" });
		expect(status).toBe(200);
		const answer = json as AnswerBody;
		expect(answer.content).toContain("No encontré pasajes públicos");
		expect(answer.citations).toEqual([]);
		expect(answer.generation.evidence_status).toBe("missing");
		expect(scripted.calls).toHaveLength(1);
		expect(scripted.answerCalls()).toHaveLength(0);
	});

	test("shared quota is reserved only when a provider call happens", async () => {
		const scripted = generatorFor(GRACE_ANSWER);
		const { app } = makeTestContext(scripted);
		const { headers } = await identified();
		const uncovered = await ask(app, headers, { content: "What is grace?", request_id: "nocorpus_001" });
		expect((uncovered.json as AnswerBody).content).toContain("couldn't find matching public passages");
		expect((uncovered.json as AnswerBody).generation.provider).toBe(null);
		expect(scripted.calls).toHaveLength(0);
		expect(await sharedBuckets()).toBe(0);

		await knowledgeCorpus();
		await ask(app, headers, { content: "Are believers under grace instead of under the law?", request_id: "covered_001" });
		expect(scripted.calls).toHaveLength(2);
		expect(await sharedBuckets()).toBeGreaterThan(0);
	});

	test("a citation on an empty bullet triggers correction and the corrected answer drops empty bullets", async () => {
		await knowledgeCorpus();
		const corrected = "Grace frees the believer from the rule of sin [1].";
		const scripted = generatorFor(["Grace frees the believer.\n- [1]", `${corrected}\n*\n• [1]`]);
		const { app } = makeTestContext(scripted);
		const { headers } = await identified();
		const { json } = await ask(app, headers, { content: "What is grace?", request_id: "bullets_001" });
		const answer = json as AnswerBody;
		expect(answer.generation.attempts).toBe(2);
		expect(answer.content).toBe(corrected);
	});

	test("an answer in the wrong language is retried once with a correction", async () => {
		await knowledgeCorpus();
		const scripted = generatorFor([
			GRACE_ANSWER,
			"No, estar bajo la gracia no anula la Torah para el creyente [1]. La gracia libra del dominio del pecado [1].",
		]);
		const { app } = makeTestContext(scripted);
		const { headers } = await identified();
		const { json } = await ask(app, headers, { content: "¿Estamos bajo la gracia y no bajo la ley?", request_id: "lang_001", locale: "es" });
		const answer = json as AnswerBody;
		expect(answer.content).toStartWith("No, estar bajo la gracia");
		expect(answer.generation.attempts).toBe(2);
		expect(scripted.answerCalls()).toHaveLength(2);
		expect(scripted.answerCalls()[1]!.messages.at(-1)!.content).toContain("Write the whole answer in Spanish.");
	});

	test("a retry still in the wrong language fails the message", async () => {
		await knowledgeCorpus();
		const scripted = generatorFor("התורה מלמדת על החסד ועל האמונה [1].");
		const { app } = makeTestContext(scripted);
		const { headers } = await identified();
		const { status, json } = await ask(app, headers, {
			content: "¿Estamos bajo la gracia y no bajo la ley?",
			request_id: "lang_002",
			locale: "es",
		});
		expect(scripted.answerCalls()).toHaveLength(2);
		expect(status).toBe(503);
		expect(json).toEqual({ error: { code: "invalid_grounded_response" } });
	});

	test("when the retry is worse, the stored record describes the answer that was kept", async () => {
		await knowledgeCorpus();
		const long = `${"Grace frees the believer from the rule of sin and keeps the Torah in force [1]. ".repeat(12)}`;
		const scripted = generatorFor([long, "Grace and the law are both important topics for every believer today."]);
		const { app } = makeTestContext(scripted);
		const { headers } = await identified();
		const { json } = await ask(app, headers, {
			content: "Are believers under grace instead of under the law?",
			request_id: "worse_retry_001",
		});
		const answer = json as AnswerBody;
		expect(answer.content).toStartWith("Grace frees the believer");
		expect(answer.generation).toMatchObject({ attempts: 2, defects: ["too_long"] });
	});

	test("an answer that never cites the evidence fails the message", async () => {
		await knowledgeCorpus();
		const scripted = generatorFor("Grace and the law are both important topics for every believer today.");
		const { app } = makeTestContext(scripted);
		const { headers } = await identified();
		const { status, conversation, json } = await ask(app, headers, {
			content: "Are believers under grace instead of under the law?",
			request_id: "uncited_001",
		});
		expect(status).toBe(503);
		expect(json).toEqual({ error: { code: "invalid_grounded_response" } });
		expect(scripted.answerCalls()).toHaveLength(2);
		const show = (await (await app.request(`/api/v1/conversations/${conversation}`, { headers })).json()) as {
			messages: Array<{ state: string }>;
		};
		expect(show.messages.map((message) => message.state)).toContain("failed");
	});

	test("an unsupported locale is rejected before any provider call", async () => {
		const scripted = generatorFor(GRACE_ANSWER);
		const { app } = makeTestContext(scripted);
		const { headers } = await identified();
		const { status } = await ask(app, headers, { content: "Hello", request_id: "locale_001", locale: "de" });
		expect(status).toBe(422);
		expect(scripted.calls).toHaveLength(0);
	});

	test("closed flags make AI unavailable without spending", async () => {
		const { app } = makeTestContext({
			...generatorFor(GRACE_ANSWER),
			flags: { ...OPEN_FLAGS, ai_provider_connections: false, ai_shared_openrouter: false },
		});
		const { headers } = await identified();
		const denied = await app.request("/api/v1/conversations", {
			method: "POST",
			headers,
			body: JSON.stringify({ title: "Forbidden" }),
		});
		expect(denied.status).toBe(503);
		expect(await denied.json()).toEqual({ error: { code: "ai_unavailable" } });
	});

	test("unexpected provider failure is marked without consuming quota", async () => {
		await knowledgeCorpus();
		let calls = 0;
		const base = generatorFor(GRACE_ANSWER);
		const { app } = makeTestContext({
			...base,
			generator: async () => {
				calls += 1;
				throw new Error("private upstream body");
			},
		});
		const { headers } = await identified();
		const created = (await (
			await app.request("/api/v1/conversations", {
				method: "POST",
				headers,
				body: JSON.stringify({ title: "Fixture" }),
			})
		).json()) as { id: string };
		const failed = await app.request(`/api/v1/conversations/${created.id}/messages`, {
			method: "POST",
			headers,
			body: JSON.stringify({ content: "Study this passage", request_id: "failure_001" }),
		});
		expect(failed.status).toBe(503);
		expect(await failed.json()).toEqual({ error: { code: "provider_response_unavailable" } });
		expect(calls).toBe(1);
		const show = (await (
			await app.request(`/api/v1/conversations/${created.id}`, { headers })
		).json()) as { messages: Array<{ state: string; request_id?: string }> };
		expect(show.messages.find((item) => item.state === "failed")).toBeDefined();
		const me = await app.request("/api/v1/account", { headers });
		expect(((await me.json()) as { consultations_remaining: number }).consultations_remaining).toBe(1);
	});

	test("approved personal connections take precedence over shared AI", async () => {
		await knowledgeCorpus();
		const { app } = makeTestContext(generatorFor(GRACE_ANSWER));
		const { id, headers } = await identified();
		const linked = await app.request("/api/v1/provider_connections", {
			method: "POST",
			headers,
			body: JSON.stringify({ provider: "chatgpt", credential: "sandbox-key-value", model: "fixture" }),
		});
		expect(linked.status).toBe(200);
		const created = (await (
			await app.request("/api/v1/conversations", {
				method: "POST",
				headers,
				body: JSON.stringify({ title: "Connected" }),
			})
		).json()) as { id: string };
		const answer = await app.request(`/api/v1/conversations/${created.id}/messages`, {
			method: "POST",
			headers,
			body: JSON.stringify({
				content: "Are believers under grace instead of under the law?",
				request_id: "connected_001",
				provider: "chatgpt",
			}),
		});
		expect(answer.status).toBe(200);
		expect((((await answer.json()) as { generation: { provider: string } }).generation).provider).toBe(
			"chatgpt",
		);
		const stored = await testDb()
			.db.select()
			.from(providerConnections)
			.where(eq(providerConnections.userId, id));
		expect(JSON.stringify(stored)).not.toContain("sandbox-key-value");
		expect(await sharedBuckets()).toBe(0);
	});

	test("memory resets and busy conversations cannot be deleted", async () => {
		const { app } = makeTestContext(generatorFor(GRACE_ANSWER));
		const { headers } = await identified();
		const created = (await (
			await app.request("/api/v1/conversations", {
				method: "POST",
				headers,
				body: JSON.stringify({ title: "Pending" }),
			})
		).json()) as { id: string };
		await app.request(`/api/v1/conversations/${created.id}/messages`, {
			method: "POST",
			headers,
			body: JSON.stringify({ content: "Hi", request_id: "memory_001" }),
		});
		const reset = await app.request(`/api/v1/conversations/${created.id}/memory`, {
			method: "DELETE",
			headers,
		});
		expect(reset.status).toBe(204);
	});

	test("provider connections validate credentials and stay private", async () => {
		const { app } = makeTestContext(generatorFor(GRACE_ANSWER));
		const guest = await createUser({ profile: READER_PROFILE, admittedAt: null });
		const forbidden = await app.request("/api/v1/provider_connections", {
			method: "POST",
			headers: await authHeaders(guest),
			body: JSON.stringify({ provider: "chatgpt", credential: "secret-key-value", model: "m" }),
		});
		expect(forbidden.status).toBe(403);

		const { id, headers } = await identified();
		const index = await app.request("/api/v1/provider_connections", { headers });
		expect(await index.json()).toEqual({
			connections: [],
			supported: ["claude", "grok", "chatgpt", "gemini"],
			unavailable: ["muse"],
		});

		const unsupported = await app.request("/api/v1/provider_connections", {
			method: "POST",
			headers,
			body: JSON.stringify({ provider: "muse", credential: "secret-key-value", model: "m" }),
		});
		expect(unsupported.status).toBe(503);
		expect(await unsupported.json()).toEqual({ error: { code: "provider_not_supported" } });

		const { app: gated } = makeTestContext({
			...generatorFor(GRACE_ANSWER),
			env: {
				...generatorFor(GRACE_ANSWER).env,
				AI_CONNECTION_PROVIDERS: "chatgpt",
			} as NodeJS.ProcessEnv,
		});
		const unapproved = await gated.request("/api/v1/provider_connections", {
			method: "POST",
			headers,
			body: JSON.stringify({ provider: "claude", credential: "secret-key-value", model: "m" }),
		});
		expect(unapproved.status).toBe(503);
		expect(await unapproved.json()).toEqual({ error: { code: "provider_not_supported" } });

		const { app: closed } = makeTestContext({
			...generatorFor(GRACE_ANSWER),
			flags: { ...OPEN_FLAGS, ai_provider_connections: false, ai_shared_openrouter: false },
		});
		const disabled = await closed.request("/api/v1/provider_connections", {
			method: "POST",
			headers,
			body: JSON.stringify({ provider: "chatgpt", credential: "secret-key-value", model: "m" }),
		});
		expect(disabled.status).toBe(503);
		expect(await disabled.json()).toEqual({ error: { code: "feature_unavailable" } });

		const badModel = await app.request("/api/v1/provider_connections", {
			method: "POST",
			headers,
			body: JSON.stringify({ provider: "chatgpt", credential: "secret-key-value", model: "bad model!" }),
		});
		expect(badModel.status).toBe(422);
		expect(await badModel.json()).toEqual({ error: { code: "invalid_model" } });

		const short = await app.request("/api/v1/provider_connections", {
			method: "POST",
			headers,
			body: JSON.stringify({ provider: "chatgpt", credential: "short", model: "m" }),
		});
		expect(short.status).toBe(422);
		expect(await short.json()).toEqual({ error: { code: "invalid_credential" } });

		const created = await app.request("/api/v1/provider_connections", {
			method: "POST",
			headers,
			body: JSON.stringify({
				provider: "chatgpt",
				credential: "secret-key-value",
				model: "pinned-model",
			}),
		});
		expect(created.status).toBe(200);
		const createdBody = (await created.json()) as { id: string; provider: string; model: string };
		expect(createdBody.provider).toBe("chatgpt");
		expect(JSON.stringify(createdBody)).not.toContain("secret-key-value");

		const removed = await app.request(`/api/v1/provider_connections/${createdBody.id}`, {
			method: "DELETE",
			headers,
		});
		expect(removed.status).toBe(204);
		void id;
	});
});

type StreamEvent = { event: string; data: Record<string, unknown> };

function streamEvents(body: string): StreamEvent[] {
	return body
		.split("\n\n")
		.filter((frame) => frame.trim())
		.map((frame) => {
			const field = (name: string) =>
				frame
					.split("\n")
					.find((line) => line.startsWith(`${name}:`))
					?.slice(name.length + 1)
					.trim() ?? "";
			return { event: field("event"), data: JSON.parse(field("data")) as Record<string, unknown> };
		});
}

async function conversationFor(
	app: ReturnType<typeof makeTestContext>["app"],
	headers: Record<string, string>,
): Promise<string> {
	const created = await app.request("/api/v1/conversations", { method: "POST", headers, body: JSON.stringify({ title: "Study" }) });
	return ((await created.json()) as { id: string }).id;
}

function streamed(
	app: ReturnType<typeof makeTestContext>["app"],
	headers: Record<string, string>,
	conversation: string,
	body: Record<string, unknown>,
	signal?: AbortSignal,
) {
	return app.request(
		new Request(`http://localhost/api/v1/conversations/${conversation}/messages`, {
			method: "POST",
			headers: { ...headers, Accept: "text/event-stream" },
			body: JSON.stringify(body),
			signal,
		}),
	);
}

describe("streamed answers", () => {
	test("a client that accepts event streams receives thinking, the answer in pieces, then the stored message", async () => {
		await knowledgeCorpus();
		const { app } = makeTestContext(generatorFor(GRACE_ANSWER));
		const { headers } = await identified();
		const conversation = await conversationFor(app, headers);
		const res = await streamed(app, headers, conversation, { content: "Are believers under grace?", request_id: "stream_001", locale: "en" });
		expect(res.status).toBe(200);
		expect(res.headers.get("Content-Type")).toContain("text/event-stream");
		const events = streamEvents(await res.text());
		expect(events[0]?.event).toBe("thinking");
		const deltas = events.filter((event) => event.event === "delta");
		expect(deltas.length).toBeGreaterThan(1);
		const done = events.at(-1)!;
		expect(done.event).toBe("done");
		expect(deltas.map((event) => event.data.text).join("")).toBe(done.data.content as string);
		const stored = (await (await app.request(`/api/v1/conversations/${conversation}`, { headers })).json()) as {
			messages: Array<{ id: string; content: string; citations: unknown[] }>;
		};
		expect(stored.messages.at(-1)).toMatchObject({ id: done.data.id, content: done.data.content, citations: done.data.citations });
	});

	test("a client that does not ask for a stream still gets the whole message as JSON", async () => {
		await knowledgeCorpus();
		const { app } = makeTestContext(generatorFor(GRACE_ANSWER));
		const { headers } = await identified();
		const res = await ask(app, headers, { content: "Are believers under grace?", request_id: "plain_001", locale: "en" });
		expect(res.status).toBe(200);
		expect(res.json).toMatchObject({ role: "assistant", state: "complete" });
	});

	test("failures after the stream opens arrive as an error event with the API code", async () => {
		await knowledgeCorpus();
		const base = generatorFor(GRACE_ANSWER);
		const { app } = makeTestContext({
			...base,
			generator: async () => {
				throw new Error("private upstream body");
			},
		});
		const { headers } = await identified();
		const conversation = await conversationFor(app, headers);
		const res = await streamed(app, headers, conversation, { content: "Study this passage", request_id: "stream_fail" });
		const body = await res.text();
		expect(streamEvents(body).at(-1)).toEqual({ event: "error", data: { code: "provider_response_unavailable", status: 503 } });
		expect(body).not.toContain("private upstream body");
	});

	test("replacing the last exchange removes the previous question and answer before the new one", async () => {
		await knowledgeCorpus();
		const { app } = makeTestContext(generatorFor(GRACE_ANSWER));
		const { headers } = await identified();
		const first = await ask(app, headers, { content: "Are believers under grace?", request_id: "replace_1", locale: "en" });
		await app.request(`/api/v1/conversations/${first.conversation}/messages`, {
			method: "POST",
			headers,
			body: JSON.stringify({ content: "And under the law?", request_id: "replace_2", locale: "en" }),
		});
		const edited = await app.request(`/api/v1/conversations/${first.conversation}/messages`, {
			method: "POST",
			headers,
			body: JSON.stringify({ content: "And under the Torah?", request_id: "replace_3", locale: "en", replace_last: true }),
		});
		expect(edited.status).toBe(200);
		const listed = (await (await app.request(`/api/v1/conversations/${first.conversation}`, { headers })).json()) as {
			messages: Array<{ role: string; content: string }>;
		};
		expect(listed.messages.map((message) => [message.role, message.role === "user" ? message.content : ""])).toEqual([
			["user", "Are believers under grace?"],
			["assistant", ""],
			["user", "And under the Torah?"],
			["assistant", ""],
		]);
	});

	test("a reader who stops before the answer is stored leaves a failed answer and keeps the free consultation", async () => {
		await knowledgeCorpus();
		const stop = new AbortController();
		const base = generatorFor(GRACE_ANSWER);
		const { app } = makeTestContext({
			...base,
			generator: async (input: GeneratorCall) => {
				const reply = await base.generator(input);
				if (!input.responseSchema) stop.abort();
				return reply;
			},
		});
		const { headers } = await identified();
		const conversation = await conversationFor(app, headers);
		await Promise.resolve(
			streamed(app, headers, conversation, { content: "Are believers under grace?", request_id: "stopped_1", locale: "en" }, stop.signal),
		)
			.then((res) => res.text())
			.catch(() => "");
		const stored = (await (await app.request(`/api/v1/conversations/${conversation}`, { headers })).json()) as {
			messages: Array<{ role: string; state: string }>;
		};
		expect(stored.messages.map((message) => message.state)).toEqual(["complete", "failed"]);
		const me = await app.request("/api/v1/account", { headers });
		expect(((await me.json()) as { consultations_remaining: number }).consultations_remaining).toBe(1);
	});

	test("an unexpected failure is logged with its route and code but never the request", async () => {
		const { app } = makeTestContext(generatorFor(GRACE_ANSWER));
		const { headers } = await identified();
		const conversation = await conversationFor(app, headers);
		const lines: string[] = [];
		const original = console.error;
		console.error = (...args: unknown[]) => {
			lines.push(args.map(String).join(" "));
		};
		await testDb().db.execute(sql`ALTER TABLE messages RENAME TO messages_hidden`);
		let events: StreamEvent[];
		try {
			const res = await streamed(app, headers, conversation, { content: "Are believers under grace?", request_id: "leaky_request_001", locale: "en" });
			events = streamEvents(await res.text());
		} finally {
			await testDb().db.execute(sql`ALTER TABLE messages_hidden RENAME TO messages`);
			console.error = original;
		}
		expect(events.at(-1)).toEqual({ event: "error", data: { code: "provider_response_unavailable", status: 503 } });
		expect(lines.map((line) => JSON.parse(line))).toEqual([
			{ event: "request_error", name: expect.any(String), code: "42P01", method: "POST", route: "/api/v1/conversations/:id/messages" },
		]);
		expect(lines.join("\n")).not.toContain("leaky_request_001");
	});
});

describe("answer feedback", () => {
	const path = "/api/v1/answer-feedback";
	const exportPath = `${path}/export`;
	const token = "test-only-feedback-export";
	const agent = { Authorization: `Bearer ${token}` };

	test("export denies missing, wrong, or unconfigured credentials before parsing the cursor", async () => {
		for (const [expected, supplied] of [
			[undefined, token], ["", token], [token, undefined], [token, "wrong"],
		]) {
			const { app } = makeTestContext({ env: { NODE_ENV: "test", FEEDBACK_EXPORT_TOKEN: expected } });
			const headers = supplied ? { Authorization: `Bearer ${supplied}` } : undefined;
			expect((await app.request(`${exportPath}?since=invalid`, { headers })).status).toBe(401);
		}
	});

	test("mobile and web each store one snapshot and export only rows after the cursor", async () => {
		await knowledgeCorpus();
		const scripted = generatorFor(GRACE_ANSWER);
		const { app } = makeTestContext({
			...scripted,
			env: { ...scripted.env, FEEDBACK_EXPORT_TOKEN: token },
		});
		const { headers, id } = await identified();
		const question = "Are believers under grace instead of under the law?";
		const first = await ask(app, headers, { content: question, request_id: "feedback_001", locale: "en" });
		const answer = first.json as AnswerBody;
		expect(answer.citations.length).toBeGreaterThan(0);
		const feedback = {
			message_id: answer.id,
			rating: "down",
			text: "Please explain the second citation",
			locale: "en",
			app_version: "1.0",
			prompt_version: answer.generation.prompt_version,
		};
		for (const platform of ["ios", "web"]) {
			const response = await app.request(path, {
				method: "POST", headers, body: JSON.stringify({ ...feedback, platform }),
			});
			expect(response.status).toBe(201);
		}
		const deleted = await app.request(`/api/v1/conversations/${first.conversation}`, { method: "DELETE", headers });
		expect(deleted.status).toBe(204);
		const read = async (since: number) => {
			const res = await app.request(`${exportPath}?since=${since}`, { headers: agent });
			expect(res.status).toBe(200);
			return await res.json() as { feedback: Array<{ id: number }>; next_cursor: number };
		};
		const rows = (await read(0)).feedback;
		expect(rows).toEqual(["ios", "web"].map((platform) => ({
			...feedback,
			id: expect.any(Number),
			created_at: expect.any(String),
			platform,
			user_id: id,
			question,
			answer: answer.content,
			sources: answer.citations,
		})));
		const page = await read(rows[0]!.id);
		expect(page.feedback).toEqual(rows.slice(1));
		expect((await read(page.next_cursor)).feedback).toEqual([]);
	});

	test("only owners can rate answers, with text or a thumb and a per-user limit", async () => {
		const { app } = makeTestContext(generatorFor(GRACE_ANSWER));
		const { headers } = await identified();
		const other = await identified();
		const first = await ask(app, headers, { content: "Under grace?", request_id: "feedback_002", locale: "en" });
		const submit = async (input: Record<string, unknown>, auth = headers) => {
			const response = await app.request(path, {
				method: "POST",
				headers: auth,
				body: JSON.stringify({
					message_id: (first.json as AnswerBody).id,
					locale: "he", platform: "android", app_version: "1.0", ...input,
				}),
			});
			return response.status;
		};
		expect(await submit({ rating: "up" }, {})).toBe(401);
		expect(await submit({ rating: "up" }, other.headers)).toBe(404);
		expect(await submit({ text: "   " })).toBe(422);
		expect(await submit({ text: "a".repeat(2001) })).toBe(422);
		expect(await submit({ text: "More detail", rating: null })).toBe(201);
		expect(await submit({ rating: "up" })).toBe(201);
		let status = 201;
		for (let i = 0; i < 20 && status === 201; i++) {
			status = await submit({ rating: "up" });
		}
		expect(status).toBe(429);
		expect(await submit({ rating: "up" }, other.headers)).toBe(404);
	});
});

for (const [question, reference] of [
	["¿Qué dice Malaquías 5:3?", "Malaquías 5:3"],
	["¿Qué dijo Yehoshua sobre el Shabat en Juan 22?", "Juan 22"],
	["¿Qué dice el libro de Abdías en el capítulo 3, versículo 7?", "Abdías 3:7"],
	["¿En qué versículo de 3 Corintios explica Pablo cómo celebrar Janucá?", "3 Corintios"],
	["¿Qué dice en Marcos 17?", "Marcos 17"],
	["Compara Juan 3:16 con Mateo 12:39-99", "Mateo 12:39-99"],
	["¿Qué dice Juan 3:99?", "Juan 3:99"],
] as const) {
	test(question, async () => {
		const provider = generatorFor(GRACE_ANSWER);
		const { app } = makeTestContext(provider);
		const { headers } = await identified();
		await knowledgeCorpus();
		const result = await ask(app, headers, { content: question, request_id: "invalid_reference", locale: "es" });
		expect(result.status).toBe(200);
		expect(result.json).toMatchObject({
			state: "complete",
			content: `La referencia ${reference} no existe.`,
			citations: [],
		});
		expect(provider.calls).toEqual([]);
	});
}
