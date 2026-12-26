import { expect, test } from "bun:test";
import {
	CLOSED_CAPABILITIES,
	capabilitiesCacheKey,
	createCapabilitiesStore,
	normalizeCapabilities,
	type ProductCapabilities,
} from "@davar/shared/productCapabilities";
import type { ProductClient } from "@davar/shared/productClient";
import en from "../../../../locales/en.json" with { type: "json" };
import es from "../../../../locales/es.json" with { type: "json" };
import he from "../../../../locales/he.json" with { type: "json" };

const apiUrl = "https://api.davar.test";

const bootstrap: ProductCapabilities = {
	...CLOSED_CAPABILITIES,
	flags: { ...CLOSED_CAPABILITIES.flags, commentary: true },
};

const enabled: ProductCapabilities = {
	flags: {
		ai_provider_connections: false,
		ai_shared_openrouter: true,
		assemblies: true,
		commentary: true,
		account_sign_in: true,
	},
	ai: { available: true, shared_openrouter: true, providers: [] },
};

test("commentary and sign-in unavailable copy exists in English, Spanish, and Hebrew", () => {
	for (const locale of [en, es, he]) {
		expect(typeof locale.featureAvailability.commentaryUnavailable).toBe(
			"string",
		);
		expect(
			locale.featureAvailability.commentaryUnavailable.length,
		).toBeGreaterThan(0);
		expect(typeof locale.featureAvailability.signInUnavailable).toBe("string");
		expect(locale.featureAvailability.signInUnavailable.length).toBeGreaterThan(
			0,
		);
	}
	expect(en.featureAvailability.commentaryUnavailable).toBe(
		"Commentary will be available soon.",
	);
	expect(en.featureAvailability.signInUnavailable).toBe(
		"Sign-in will be available soon.",
	);
	expect(es.featureAvailability.commentaryUnavailable).toBe(
		"El comentario estará disponible pronto.",
	);
	expect(es.featureAvailability.signInUnavailable).toBe(
		"El inicio de sesión estará disponible pronto.",
	);
	expect(he.featureAvailability.commentaryUnavailable).toBe(
		"הפירוש יהיה זמין בקרוב.",
	);
	expect(he.featureAvailability.signInUnavailable).toBe(
		"ההתחברות תהיה זמינה בקרוב.",
	);
});

test("capabilities fail closed on malformed responses and enforce parent flags", () => {
	for (const value of [
		null,
		{},
		[],
		{ flags: { assemblies: "true" } },
		{ ai: { available: true } },
	]) {
		expect(normalizeCapabilities(value)).toEqual(CLOSED_CAPABILITIES);
	}
	expect(
		normalizeCapabilities({
			...enabled,
			ai: { ...enabled.ai, providers: ["claude"] },
		}).ai.providers,
	).toEqual([]);
});

test("logout restores bootstrap capabilities immediately and discards late account responses", async () => {
	const responses: ((value: ProductCapabilities) => void)[] = [];
	const requests: { public: boolean }[] = [];
	let authenticated = true;
	const api = {
		baseUrl: apiUrl,
		authenticated: () => authenticated,
		request: (_path: string, options: { public: boolean }) => {
			requests.push(options);
			return new Promise<ProductCapabilities>((resolve) =>
				responses.push(resolve),
			);
		},
	} as Pick<ProductClient, "authenticated" | "request" | "baseUrl">;
	const store = createCapabilitiesStore(api);
	store.setOwner("reader");
	const first = store.refresh();
	expect(requests).toHaveLength(1);
	responses[0](enabled);
	await first;
	expect(store.getSnapshot().capabilities).toEqual(enabled);
	const late = store.refresh();
	authenticated = false;
	store.setOwner(null);
	expect(store.getSnapshot().capabilities).toEqual(bootstrap);
	const loggedOut = store.refresh();
	responses[1](enabled);
	await late;
	expect(store.getSnapshot().capabilities).toEqual(bootstrap);
	responses[2](CLOSED_CAPABILITIES);
	await loggedOut;
	expect(requests.map((r) => r.public)).toEqual([false, false, true]);
});

test("a failed refresh drops previously enabled capabilities", async () => {
	let offline = false;
	const api = {
		baseUrl: apiUrl,
		authenticated: () => false,
		request: async () => {
			if (offline) throw new Error("offline");
			return enabled;
		},
	} as Pick<ProductClient, "authenticated" | "request" | "baseUrl">;
	const store = createCapabilitiesStore(api);
	await store.refresh();
	expect(store.getSnapshot().capabilities.ai.available).toBe(true);
	offline = true;
	await store.refresh();
	expect(store.getSnapshot()).toEqual({
		capabilities: CLOSED_CAPABILITIES,
		resolved: true,
		ready: true,
	});
});

function memoryCache(entries: Record<string, ProductCapabilities> = {}) {
	const values = new Map(
		Object.entries(entries).map(([key, value]) => [key, JSON.stringify(value)]),
	);
	return {
		values,
		read: (key: string) => values.get(key) ?? null,
		write: (key: string, value: string) => {
			values.set(key, value);
		},
	};
}

function serverApi(answer: () => Promise<ProductCapabilities>) {
	let authenticated = false;
	return {
		signIn: () => {
			authenticated = true;
		},
		signOut: () => {
			authenticated = false;
		},
		api: {
			baseUrl: apiUrl,
			authenticated: () => authenticated,
			request: () => answer(),
		} as unknown as Pick<
			ProductClient,
			"authenticated" | "request" | "baseUrl"
		>,
	};
}

test("only Commentary opens before an uncached response and an explicit false closes it", async () => {
	const { api } = serverApi(async () => CLOSED_CAPABILITIES);
	const store = createCapabilitiesStore(api, memoryCache());
	const refresh = store.refresh();
	expect(store.getSnapshot()).toEqual({
		capabilities: bootstrap,
		ready: false,
		resolved: false,
	});
	await refresh;
	expect(store.getSnapshot().capabilities.flags.commentary).toBe(false);
});

test("an asynchronous cached disable closes Commentary before refresh", async () => {
	const { api } = serverApi(async () => enabled);
	const store = createCapabilitiesStore(api, {
		read: async () => JSON.stringify(CLOSED_CAPABILITIES),
		write: () => {},
	});
	expect(store.getSnapshot().capabilities.flags.commentary).toBe(true);
	await Promise.resolve();
	expect(store.getSnapshot()).toEqual({
		capabilities: CLOSED_CAPABILITIES,
		resolved: true,
		ready: false,
	});
});

test("a reload shows cached capabilities before the server answers, then the server overwrites them", async () => {
	const cache = memoryCache({
		[capabilitiesCacheKey(apiUrl, null)]: enabled,
	});
	let answer = (_value: ProductCapabilities) => {};
	const { api } = serverApi(() => new Promise((resolve) => (answer = resolve)));
	const store = createCapabilitiesStore(api, cache);
	expect(store.getSnapshot()).toEqual({
		capabilities: enabled,
		ready: false,
		resolved: true,
	});
	const refresh = store.refresh();
	answer(CLOSED_CAPABILITIES);
	await refresh;
	expect(store.getSnapshot()).toEqual({
		capabilities: CLOSED_CAPABILITIES,
		resolved: true,
		ready: true,
	});
	await Promise.resolve();
	const reloaded = createCapabilitiesStore(api, cache);
	expect(reloaded.getSnapshot().capabilities.flags.commentary).toBe(false);
});

test("a failed refresh closes and clears the cached capabilities", async () => {
	const cache = memoryCache({
		[capabilitiesCacheKey(apiUrl, null)]: enabled,
	});
	const { api } = serverApi(async () => {
		throw new Error("offline");
	});
	const store = createCapabilitiesStore(api, cache);
	await store.refresh();
	expect(store.getSnapshot().capabilities).toEqual(CLOSED_CAPABILITIES);
	await Promise.resolve();
	expect(
		createCapabilitiesStore(api, cache).getSnapshot().capabilities,
	).toEqual(CLOSED_CAPABILITIES);
});

test("switching accounts or signing out only reads that account's own cache", async () => {
	const cache = memoryCache({
		[capabilitiesCacheKey(apiUrl, "reader")]: enabled,
	});
	const pending: ((value: ProductCapabilities) => void)[] = [];
	const { api } = serverApi(
		() => new Promise((resolve) => pending.push(resolve)),
	);
	const store = createCapabilitiesStore(api, cache);
	expect(store.getSnapshot().capabilities).toEqual(bootstrap);
	store.setOwner("reader");
	expect(store.getSnapshot()).toEqual({
		capabilities: enabled,
		ready: false,
		resolved: true,
	});
	store.setOwner("other");
	expect(store.getSnapshot()).toEqual({
		capabilities: bootstrap,
		resolved: false,
		ready: false,
	});
	store.setOwner(null);
	expect(store.getSnapshot().capabilities).toEqual(bootstrap);
	for (const resolve of pending) resolve(CLOSED_CAPABILITIES);
	await Promise.resolve();
	await Promise.resolve();
	expect(cache.values.get(capabilitiesCacheKey(apiUrl, "reader"))).toBe(
		JSON.stringify(enabled),
	);
	expect(cache.values.has(capabilitiesCacheKey(apiUrl, "other"))).toBe(false);
});

test("an asynchronous cache read never overrides a server answer or another account", async () => {
	const stored = JSON.stringify(enabled);
	const reads: ((value: string | null) => void)[] = [];
	const cache = {
		read: () => new Promise<string | null>((resolve) => reads.push(resolve)),
		write: () => {},
	};
	const { api } = serverApi(async () => CLOSED_CAPABILITIES);
	const store = createCapabilitiesStore(api, cache);
	store.setOwner("reader");
	await store.refresh();
	for (const resolve of reads) resolve(stored);
	await Promise.resolve();
	expect(store.getSnapshot()).toEqual({
		capabilities: CLOSED_CAPABILITIES,
		resolved: true,
		ready: true,
	});

	const silent = serverApi(() => new Promise(() => {}));
	const slow = createCapabilitiesStore(silent.api, cache);
	slow.setOwner("reader");
	const readerRead = reads.at(-1);
	slow.setOwner("writer");
	const writerRead = reads.at(-1);
	readerRead?.(stored);
	await Promise.resolve();
	expect(slow.getSnapshot().capabilities).toEqual(bootstrap);
	writerRead?.(stored);
	await Promise.resolve();
	expect(slow.getSnapshot()).toEqual({
		capabilities: enabled,
		ready: false,
		resolved: true,
	});
});

test("sign-in keeps anonymous Assemblies and AI visible until the account disables them", async () => {
	let response = enabled;
	const { api, signIn } = serverApi(async () => response);
	const store = createCapabilitiesStore(api);
	await store.refresh();
	response = CLOSED_CAPABILITIES;
	signIn();
	store.setOwner("reader");
	expect(store.getSnapshot().capabilities).toEqual(enabled);
	expect(store.getSnapshot().ready).toBe(false);
	expect(store.getSnapshot().resolved).toBe(true);
	await store.refresh();
	expect(store.getSnapshot().capabilities).toEqual(CLOSED_CAPABILITIES);
});

test("sign-in publishes the cached account flags without an intermediate bootstrap", () => {
	const { api, signIn } = serverApi(async () => enabled);
	const store = createCapabilitiesStore(
		api,
		memoryCache({
			[capabilitiesCacheKey(apiUrl, null)]: enabled,
			[capabilitiesCacheKey(apiUrl, "reader")]: CLOSED_CAPABILITIES,
		}),
	);
	const seen: ProductCapabilities[] = [];
	store.subscribe(() => seen.push(store.getSnapshot().capabilities));
	signIn();
	store.setOwner("reader");
	expect(seen).toEqual([CLOSED_CAPABILITIES]);
});
