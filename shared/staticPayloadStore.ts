export const STATIC_PAYLOAD_LIMIT = 24;
export const STATIC_PAYLOAD_CHARS = 120_000;

export type StaticPayloadStore = {
	version: string | null;
	order: string[];
	entries: Record<string, string>;
};

export const emptyStaticPayloadStore = (): StaticPayloadStore => ({
	version: null,
	order: [],
	entries: {},
});

export const parseStaticPayloadStore = (
	raw: string | null,
): StaticPayloadStore => {
	if (!raw) return emptyStaticPayloadStore();
	try {
		const parsed = JSON.parse(raw) as StaticPayloadStore;
		if (!parsed || typeof parsed.entries !== "object" || !parsed.entries) {
			return emptyStaticPayloadStore();
		}
		return {
			version: typeof parsed.version === "string" ? parsed.version : null,
			order: Array.isArray(parsed.order) ? parsed.order : [],
			entries: parsed.entries,
		};
	} catch {
		return emptyStaticPayloadStore();
	}
};

export const payloadKeyIsCacheable = (cacheKey: string): boolean =>
	!cacheKey.endsWith("version.json") &&
	!cacheKey.endsWith("metadata.json") &&
	!cacheKey.endsWith("manifest.json");

export const readPayloadEntry = <T>(
	store: StaticPayloadStore,
	key: string,
): T | null => {
	if (!payloadKeyIsCacheable(key)) return null;
	const body = store.entries[key];
	if (!body) return null;
	try {
		return JSON.parse(body) as T;
	} catch {
		return null;
	}
};

export const rememberPayloadEntry = (
	store: StaticPayloadStore,
	key: string,
	value: unknown,
): StaticPayloadStore | null => {
	if (!payloadKeyIsCacheable(key)) return null;
	let body: string;
	try {
		body = JSON.stringify(value);
	} catch {
		return null;
	}
	if (body.length > STATIC_PAYLOAD_CHARS) return null;

	const next: StaticPayloadStore = {
		version: store.version,
		order: store.order.filter((entry) => entry !== key),
		entries: { ...store.entries },
	};
	next.order.push(key);
	next.entries[key] = body;
	while (next.order.length > STATIC_PAYLOAD_LIMIT) {
		const oldest = next.order.shift();
		if (oldest) delete next.entries[oldest];
	}
	return next;
};

export const notePayloadVersion = (
	store: StaticPayloadStore,
	version: string | null,
): StaticPayloadStore | null => {
	if (!version) return null;
	if (store.version && store.version !== version) {
		return { version, order: [], entries: {} };
	}
	return { ...store, version };
};
