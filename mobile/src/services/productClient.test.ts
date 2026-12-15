// Bun provides this module at runtime; Expo does not index it.
import { describe, expect, test } from "bun:test";
import {
	ProductClient,
	ProductApiError,
	type ProductTransport,
} from "../../../shared/productClient";
import { scriptureContext } from "../../../shared/productContracts";
const storage = () => {
	const map = new Map<string, string>();
	return {
		map,
		get: async (k: string) => map.get(k) || null,
		set: async (k: string, v: string) => {
			map.set(k, v);
		},
		remove: async (k: string) => {
			map.delete(k);
		},
	};
};
describe("product account cache", () => {
	test("default browser transport retains the global fetch receiver", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = function (this: unknown) {
			expect(this).toBe(globalThis);
			return Promise.resolve(new Response("{}"));
		} as unknown as typeof fetch;
		try {
			const api = new ProductClient("https://api.example", storage());
			await api.request("/articles", { public: true });
		} finally {
			globalThis.fetch = original;
		}
	});
	test("cancelled reads abort the transport and never return cached results", async () => {
		const cache = storage();
		const controller = new AbortController();
		const api = new ProductClient("https://api.example", cache, (_, init) => {
			if (!cache.map.size) return Promise.resolve(new Response("{}"));
			return new Promise((_, reject) => {
				init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
			});
		});
		const options = { public: true, cache: true, signal: controller.signal };
		await api.request("/cities?q=Sa", options);
		const pending = api.request("/cities?q=Sa", options);
		controller.abort();
		await expect(pending).rejects.toThrow("aborted");
	});
	test("network loss can reuse reads but authorization errors cannot", async () => {
		const cache = storage();
		let status = "success";
		const transport = (async () => {
			if (status === "offline") throw new TypeError("offline");
			return new Response(
				JSON.stringify(
					status === "success"
						? { id: "user-1" }
						: { error: { code: "forbidden" } },
				),
				{ status: status === "denied" ? 403 : 200 },
			);
		}) as ProductTransport;
		const api = new ProductClient("https://api.example", cache, transport);
		await api.setSession("token", "user-1");
		expect(
			await api.request<{ id: string }>("/account", { cache: true }),
		).toEqual({ id: "user-1" });
		status = "offline";
		expect(
			await api.request<{ id: string }>("/account", { cache: true }),
		).toEqual({ id: "user-1" });
		status = "denied";
		await expect(
			api.request("/account", { cache: true }),
		).rejects.toBeInstanceOf(ProductApiError);
		await api.setSession(null, null);
		expect(cache.map.size).toBe(0);
	});
	test("a response arriving after logout is discarded", async () => {
		let finish!: (value: Response) => void;
		const transport = (() =>
			new Promise<Response>((resolve) => {
				finish = resolve;
			})) as ProductTransport;
		const cache = storage();
		const api = new ProductClient("https://api.example", cache, transport);
		await api.setSession("token", "first");
		const pending = api.request("/account", { cache: true });
		await api.setSession(null, null);
		finish(new Response(JSON.stringify({ secret: "first" })));
		await expect(pending).rejects.toBeInstanceOf(ProductApiError);
		expect(cache.map.size).toBe(0);
	});
	test("restoring or clearing a session preserves an in-flight public calendar request", async () => {
		let finish!: (value: Response) => void;
		let headers: HeadersInit | undefined;
		const cache = storage();
		const api = new ProductClient("https://api.example", cache, (_url, init) => {
			headers = init?.headers;
			return new Promise<Response>((resolve) => {
				finish = resolve;
			});
		});
		await api.setSession("first-token", "first");
		const pending = api.request("/calendar/upcoming", {
			public: true,
			cache: true,
		});
		await api.setSession("restored-token", "second");
		await api.setSession(null, null);
		finish(new Response(JSON.stringify({ days: [] })));
		await expect(pending).resolves.toEqual({ days: [] });
		expect(new Headers(headers).has("Authorization")).toBe(false);
		expect(cache.map.has("davar-v2-cache/public//calendar/upcoming")).toBe(true);
	});
	test("successful mutations invalidate stale reads", async () => {
		const cache = storage();
		const api = new ProductClient(
			"https://api.example",
			cache,
			(async () => new Response("{}")) as ProductTransport,
		);
		await api.setSession("token", "first");
		await api.request("/account", { cache: true });
		expect(cache.map.size).toBe(1);
		await api.request("/account", { method: "PATCH", body: {} });
		expect(cache.map.size).toBe(0);
	});
	test("context preserves source reference, edition, and word position", () => {
		const context = scriptureContext({
			bookId: "John",
			chapter: 1,
			verse: 1,
			edition: "hutter",
			word: { index: 0, text: "דבר" },
		});
		expect(context.reference.system_id).toBe("davar-v1");
		expect(context.reference.book_id).toBe("john");
		expect(context.edition_id).toBe("hutter");
		expect(context.token_index).toBe(0);
		expect(() =>
			scriptureContext({ bookId: "John", chapter: 1, verse: 1, edition: "" }),
		).toThrow();
	});
});
describe("streamed answers", () => {
	const frames =
		'event: thinking\ndata: {}\n\nevent: delta\ndata: {"text":"Abba "}\n\nevent: delta\ndata: {"text":"is father."}\n\nevent: done\ndata: {"id":"answer"}\n\n';
	const streamedClient = async (respond: () => Response) => {
		const sent: RequestInit[] = [];
		const api = new ProductClient("https://api.example", storage(), (async (
			_url: string,
			init?: RequestInit,
		) => {
			sent.push(init ?? {});
			return respond();
		}) as ProductTransport);
		await api.setSession("token", "user-1");
		const events: { event: string; data: unknown }[] = [];
		const run = () =>
			api.stream("/conversations/c/messages", { content: "Abba?" }, (event) =>
				events.push(event),
			);
		return { run, events, sent };
	};
	test("events split across network chunks arrive whole and in order", async () => {
		const bytes = new TextEncoder().encode(frames);
		const { run, events, sent } = await streamedClient(
			() =>
				new Response(
					new ReadableStream({
						start(controller) {
							for (let index = 0; index < bytes.length; index += 7)
								controller.enqueue(bytes.slice(index, index + 7));
							controller.close();
						},
					}),
				),
		);
		await run();
		expect(events).toEqual([
			{ event: "thinking", data: {} },
			{ event: "delta", data: { text: "Abba " } },
			{ event: "delta", data: { text: "is father." } },
			{ event: "done", data: { id: "answer" } },
		]);
		expect(new Headers(sent[0]?.headers).get("Accept")).toBe(
			"text/event-stream",
		);
	});
	test("a runtime without readable bodies still receives every event at the end", async () => {
		const { run, events } = await streamedClient(
			() =>
				({
					ok: true,
					status: 200,
					body: null,
					text: async () => frames,
				}) as unknown as Response,
		);
		await run();
		expect(events.map(({ event }) => event)).toEqual([
			"thinking",
			"delta",
			"delta",
			"done",
		]);
	});
	test("error events and refused requests surface the API code", async () => {
		const failing = await streamedClient(
			() =>
				new Response(
					'event: thinking\ndata: {}\n\nevent: error\ndata: {"code":"provider_connection_required","status":402}\n\n',
				),
		);
		const streamed = await failing.run().catch((error) => error);
		expect(streamed).toBeInstanceOf(ProductApiError);
		expect(streamed).toMatchObject({
			code: "provider_connection_required",
			status: 402,
		});
		const refused = await streamedClient(
			() =>
				new Response(JSON.stringify({ error: { code: "rate_limited" } }), {
					status: 429,
				}),
		);
		expect(await refused.run().catch((error) => error)).toMatchObject({
			code: "rate_limited",
			status: 429,
		});
	});
	test("streaming needs a signed-in session", async () => {
		const api = new ProductClient("https://api.example", storage());
		expect(
			await api.stream("/conversations/c/messages", {}, () => {}).catch(
				(error) => error,
			),
		).toMatchObject({ code: "authentication_required" });
	});
});
