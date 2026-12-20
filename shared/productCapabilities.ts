import type { ProductClient } from "./productClient";

export const CAPABILITY_FLAG_KEYS = [
	"ai_provider_connections",
	"ai_shared_openrouter",
	"assemblies",
	"commentary",
	"account_sign_in",
] as const;

export type CapabilityFlagKey = (typeof CAPABILITY_FLAG_KEYS)[number];

export type ProductCapabilities = {
	flags: Record<CapabilityFlagKey, boolean>;
	ai: { available: boolean; shared_openrouter: boolean; providers: string[] };
};

function capabilityFlags(read: (key: CapabilityFlagKey) => boolean): Record<CapabilityFlagKey, boolean> {
	const flags = {} as Record<CapabilityFlagKey, boolean>;
	for (const key of CAPABILITY_FLAG_KEYS) flags[key] = read(key) === true;
	return flags;
}

export const CLOSED_CAPABILITIES: ProductCapabilities = {
	flags: capabilityFlags(() => false),
	ai: { available: false, shared_openrouter: false, providers: [] },
};

const BOOTSTRAP_CAPABILITIES: ProductCapabilities = {
	...CLOSED_CAPABILITIES,
	flags: { ...CLOSED_CAPABILITIES.flags, commentary: true },
};

export function accountEntryOpen(capabilities: ProductCapabilities, authenticated: boolean): boolean {
	return authenticated || capabilities.flags.account_sign_in === true;
}

export function normalizeCapabilities(value: unknown): ProductCapabilities {
	const input = value as Partial<ProductCapabilities> | null;
	const flags = capabilityFlags((key) => input?.flags?.[key] === true);
	return {
		flags,
		ai: {
			available: (flags.ai_provider_connections || flags.ai_shared_openrouter) && input?.ai?.available === true,
			shared_openrouter: flags.ai_shared_openrouter && input?.ai?.shared_openrouter === true,
			providers: flags.ai_provider_connections && Array.isArray(input?.ai?.providers)
				? input.ai.providers.filter((provider): provider is string => typeof provider === "string") : [],
		},
	};
}

export type CapabilitiesCache = {
	read(key: string): string | null | Promise<string | null>;
	write(key: string, value: string): void | Promise<void>;
};

function cachedCapabilities(raw: string | null): ProductCapabilities | null {
	if (!raw) return null;
	try {
		return normalizeCapabilities(JSON.parse(raw));
	} catch {
		return null;
	}
}

export function capabilitiesCacheKey(apiUrl: string, owner: string | null): string {
	return `davar.capabilities:${apiUrl}:${owner === null ? "anonymous" : `account:${owner}`}`;
}

export function createCapabilitiesStore(
	api: Pick<ProductClient, "request" | "authenticated" | "baseUrl">,
	cache?: CapabilitiesCache,
) {
	let owner: string | null = null;
	let version = 0;
	let pending: Promise<void> | null = null;
	let state = { capabilities: BOOTSTRAP_CAPABILITIES, ready: false };
	const listeners = new Set<() => void>();
	const publish = (capabilities: ProductCapabilities, ready: boolean) => {
		state = { capabilities, ready };
		for (const listener of listeners) listener();
	};
	const key = () => capabilitiesCacheKey(api.baseUrl, owner);
	const remember = (capabilities: ProductCapabilities) => {
		if (!cache) return;
		const target = key();
		void Promise.resolve()
			.then(() => cache.write(target, JSON.stringify(capabilities)))
			.catch(() => {});
	};
	function hydrate() {
		if (!cache) return;
		const hydrateVersion = version;
		const apply = (raw: string | null) => {
			const capabilities = cachedCapabilities(raw);
			if (capabilities && hydrateVersion === version && !state.ready) publish(capabilities, false);
		};
		try {
			const raw = cache.read(key());
			if (raw instanceof Promise) raw.then(apply, () => {});
			else apply(raw);
		} catch {}
	}
	function refresh(): Promise<void> {
		if (pending) return pending;
		const requestVersion = version;
		const request = api.request<ProductCapabilities>("/capabilities", { public: !api.authenticated() })
			.then((value) => {
				if (requestVersion !== version) return;
				const capabilities = normalizeCapabilities(value);
				publish(capabilities, true);
				remember(capabilities);
			})
			.catch(() => {
				if (requestVersion !== version) return;
				publish(CLOSED_CAPABILITIES, true);
				remember(CLOSED_CAPABILITIES);
			})
			.finally(() => { if (pending === request) pending = null; });
		pending = request;
		return request;
	}
	hydrate();
	return {
		getSnapshot: () => state,
		subscribe: (listener: () => void) => {
			listeners.add(listener);
			return () => { listeners.delete(listener); };
		},
		refresh,
		setOwner: (next: string | null) => {
			if (next === owner) return;
			owner = next;
			version++;
			pending = null;
			publish(BOOTSTRAP_CAPABILITIES, false);
			hydrate();
			void refresh();
		},
	};
}
