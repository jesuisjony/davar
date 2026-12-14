import SwaggerParser from "@apidevtools/swagger-parser";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { coverageResponse } from "../src/services/commentaryText.js";
import { importKnowledge, importWritings, readShaulCheckout, readWritings } from "../src/services/knowledge/corpus.js";
import { makeTestContext, seedFeedState, testDb, testEnv, truncateAll } from "./helper.js";

let app: ReturnType<typeof makeTestContext>["app"];
let client: Client;

beforeEach(async () => {
	await truncateAll();
	const verses = Array.from({ length: 176 }, (_, i) => i + 1);
	app = makeTestContext({
		env: testEnv({ NODE_ENV: "development", DAVAR_DEV_SANDBOX: "1" }),
		loadBook: async (url) => ({
			chapters: [url.includes("/ts2009/")
				? { number: 119, verses: verses.map((number) => ({ number, translation: "mock" })) }
				: { chapter: 119, verses: verses.map((verse) => ({ verse, tth: "mock" })) }],
		}),
	}).app;
	client = new Client({ name: "test", version: "1" });
	const transport = new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
		fetch: async (url, init) => app.request(new Request(String(url), init)),
	});
	await client.connect(transport);
	expect(transport.sessionId).toBeUndefined();
});

afterEach(async () => client.close());

async function call(name: string, args: Record<string, unknown>) {
	const [response, rest] = await Promise.all([
		client.callTool({ name, arguments: args }),
		app.request(`/api/v1/tools/${name}`, {
			method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(args),
		}),
	]);
	expect(response.isError).toBeFalsy();
	expect(response.structuredContent).toBeDefined();
	expect(response.content).toEqual([{ type: "text", text: JSON.stringify(response.structuredContent) }]);
	expect(rest.status).toBe(200);
	const expected = { ...response.structuredContent as Record<string, unknown> };
	if (name === "get_calendar") expected.generated_at = expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/);
	expect(await rest.json()).toEqual(expected);
	return response.structuredContent as Record<string, unknown>;
}

test("stateless discovery advertises only the six public read-only tools", async () => {
	expect(client.getInstructions()).toContain("Yehoshua");
	expect(client.getInstructions()).toContain("search_verses");
	const { tools } = await client.listTools();
	expect(tools.map(({ name }) => name).sort()).toEqual([
		"get_calendar", "get_scripture", "get_source", "search_knowledge", "search_locations", "search_verses",
	]);
	for (const tool of tools) {
		expect(tool.title).toBeTruthy();
		expect(tool.annotations?.readOnlyHint).toBe(true);
		expect(tool.outputSchema?.type).toBe("object");
	}
});

test("knowledge cites article cards and gives localized guidance for missing coverage", async () => {
	await loadFixture();
	const found = await call("search_knowledge", { query: "bajo la gracia" });
	expect(found.coverage).toBe("ok");
	expect(found.evidence).toContainEqual(expect.objectContaining({ n: 1, role: "card", attribution: expect.any(String) }));
	const missing = await call("search_knowledge", { query: "unmatchedxyz", locale: "he" });
	expect(missing).toMatchObject({ coverage: "none", response: coverageResponse("he"), evidence: [] });
});

async function loadFixture() {
	const snapshot = await readShaulCheckout(join(import.meta.dir, "fixtures", "shaul"));
	await importKnowledge(testDb().db, snapshot, { apply: true, revision: "fixture" });
}

test("REST and MCP return the cited study with its attribution", async () => {
	const writings = await readWritings(join(import.meta.dir, "fixtures", "writings"));
	await importWritings(testDb().db, writings, { apply: true });
	const search = await call("search_knowledge", { query: "pomegranates" });
	expect(search.coverage).toBe("ok");
	expect(search.evidence).toHaveLength(1);
	const [item] = search.evidence as Record<string, unknown>[];
	expect(item).toMatchObject({
		role: "passage",
		kind: "writing",
		title: "The harvest",
		url: "https://example.org/collection",
		attribution: "Fixture author",
		text: "The workers gathered ripe pomegranates in baskets.",
	});
	const { source_id, section } = item!;
	expect(source_id).toMatch(/^writing:.+/);
	const source = await call("get_source", { source_id, section });
	expect(item).toMatchObject(source);
});

test("search and source lookup return only timestamped transcript excerpts", async () => {
	await loadFixture();
	const source_id = "youtube:fixtureVid01";
	const search = await call("search_knowledge", { query: "Bar Enash" });
	expect(search.evidence).toHaveLength(1);
	const source = await call("get_source", { source_id, start_seconds: 125 });
	for (const item of [source, ...(search.evidence as Record<string, unknown>[])]) {
		expect(item).toMatchObject({ source_id, start_seconds: 125, url: "https://www.youtube.com/watch?v=fixtureVid01&t=125s" });
		expect(item.text).toContain("Bar Enash");
		expect(String(item.text).split(/\s+/).length).toBeLessThanOrEqual(300);
	}
	const short = await call("get_source", { source_id: "youtube:fixtureVid02", start_seconds: 0 });
	expect(short.text).not.toContain("del descanso");
	const later = await call("get_source", { source_id: "youtube:fixtureVid02", start_seconds: 4 });
	expect(later.text).toContain("del descanso");
	expect(later.url).toEndWith("&t=4s");
});

test("TS2009 always carries the licensed notice and caps chapters and ranges at 100 verses", async () => {
	for (const range of [{}, { verse: 2, end_verse: 176 }, { verse: 1 }]) {
		const data = await call("get_scripture", {
			translation: "TS2009", reference: { book_id: "psalms", chapter: 119, ...range },
		});
		expect(data.attribution).toBe("Scripture taken from The Scriptures, Copyright by Institute for Scripture Research. Used by permission.");
		expect(data.verses).toHaveLength(range.verse === 1 ? 1 : 100);
	}
});

test("TTH returns the entire chapter", async () => {
	const data = await call("get_scripture", { translation: "TTH", reference: { book_id: "psalms", chapter: 119 } });
	expect(data.verses).toHaveLength(176);
	expect(data.attribution).toContain("Natanael Doldan");
});

for (const mode of ["today", "upcoming"]) {
	test(`calendar returns the requested days for ${mode}`, async () => {
		await seedFeedState();
		const data = await call("get_calendar", {
			mode, days: 3, latitude: 31.78, longitude: 35.23,
			timezone: "Asia/Jerusalem", instant: "2026-09-30T12:00:00Z",
		});
		expect(data.days).toHaveLength(mode === "today" ? 1 : 3);
	});
}

test("verse search cites the Amalekite's own words", async () => {
	const data = await call("search_verses", {
		query: "El que dijo que mató a Shaul rey de Israel, ¿de dónde era?",
		locale: "es",
	});
	const verses = data.verses as Array<{ title: string; text: string }>;
	expect(data.coverage).toBe("ok");
	expect(data.attribution).toContain("Natanael Doldan");
	expect(verses.map(({ title }) => title)).toEqual(expect.arrayContaining(["2 Samuel 1:8", "2 Samuel 1:13"]));
	for (const title of ["2 Samuel 1:8", "2 Samuel 1:13"]) {
		expect(verses.find((verse) => verse.title === title)?.text.toLowerCase()).toContain("amalek");
	}
});

test("location search returns public coordinates", async () => {
	const { cities } = await call("search_locations", { q: "Jeru" });
	expect(cities).toEqual([{ city: "Jerusalem", country: "Israel", latitude: 31.8, longitude: 35.25 }]);
});

test("MCP rejects batches and rate limits by IP", async () => {
	const { app } = makeTestContext({ remoteAddr: "192.0.2.1" });
	const post = () => app.request("/mcp", { method: "POST", body: "[]" });
	expect((await post()).status).toBe(400);
	const responses = await Promise.all(Array.from({ length: 61 }, post));
	expect(responses.some(({ status }) => status === 429)).toBe(true);
});

test("public docs link to a valid OpenAPI operation for each MCP tool", async () => {
	const docs = await app.request("/api/docs");
	expect(docs.status).toBe(200);
	expect(await docs.text()).toContain('href="/openapi.json"');
	const response = await app.request("/openapi.json");
	expect(response.status).toBe(200);
	const spec = await response.json() as import("openapi-types").OpenAPIV3_1.Document;
	expect(spec.openapi).toBe("3.1.0");
	await SwaggerParser.validate(spec);
	const { tools } = await client.listTools();
	expect(Object.keys(spec.paths ?? {})).toHaveLength(tools.length);
	for (const { name, title, description } of tools) {
		expect(spec.paths?.[`/api/v1/tools/${name}`]?.post).toMatchObject({ operationId: name, summary: title, description });
	}
});

test("REST rejects invalid location arguments", async () => {
	const response = await app.request("/api/v1/tools/search_locations", { method: "POST", body: '{"q":"x"}' });
	expect(response.status).toBe(400);
});
