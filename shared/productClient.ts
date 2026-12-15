export interface CacheStorage {
	get(key: string): Promise<string | null>;
	set(key: string, value: string): Promise<void>;
	remove(key: string): Promise<void>;
}
export function createMemoryCacheStorage(): CacheStorage {
	const values = new Map<string, string>();
	return {
		get: async (key) => values.get(key) ?? null,
		set: async (key, value) => {
			values.set(key, value);
		},
		remove: async (key) => {
			values.delete(key);
		},
	};
}
export class ProductApiError extends Error {
	constructor(
		public code: string,
		public status: number,
	) {
		super(code);
	}
}
export type StreamEvent = { event: string; data: unknown };

const STREAM_IDLE_MS = 35000;

function streamFrame(frame: string): StreamEvent | null {
	const field = (name: string) =>
		frame
			.split("\n")
			.filter((line) => line.startsWith(`${name}:`))
			.map((line) => line.slice(name.length + 1).replace(/^ /, ""))
			.join("\n");
	const data = field("data");
	return data ? { event: field("event") || "message", data: JSON.parse(data) } : null;
}

async function refuseFailure(response: Response): Promise<void> {
	if (response.ok) return;
	const payload = await response.json().catch(() => null);
	throw new ProductApiError(
		payload?.error?.code || "request_failed",
		response.status,
	);
}

export type ProductTransport = (
	url: string,
	init?: RequestInit,
) => Promise<Response>;
export class ProductClient {
	private token: string | null = null;
	private owner: string | null = null;
	private generation = 0;
	private keys = new Set<string>();
	constructor(
		readonly baseUrl: string,
		private storage: CacheStorage,
		private transport: ProductTransport = (url, init) =>
			globalThis.fetch(url, init),
	) {
		if (!/^https?:\/\//.test(baseUrl)) throw new Error("Invalid API URL");
	}
	authenticated() {
		return !!this.token && !!this.owner;
	}
	async setSession(token: string | null, owner: string | null) {
		this.generation++;
		this.token = token;
		this.owner = owner;
		await this.clearCache();
	}
	async clearCache() {
		const keys = [...this.keys];
		this.keys.clear();
		await Promise.all(keys.map((key) => this.storage.remove(key)));
	}
	async stream(
		path: string,
		body: unknown,
		onEvent: (event: StreamEvent) => void,
		signal?: AbortSignal,
	): Promise<void> {
		if (!path.startsWith("/") || path.startsWith("//"))
			throw new Error("Invalid API path");
		const generation = this.generation;
		const token = this.token;
		if (!token || !this.owner)
			throw new ProductApiError("authentication_required", 401);
		const controller = new AbortController();
		const abort = () => controller.abort();
		signal?.addEventListener("abort", abort);
		let idle = setTimeout(abort, STREAM_IDLE_MS);
		let buffer = "";
		const receive = (chunk: string) => {
			clearTimeout(idle);
			idle = setTimeout(abort, STREAM_IDLE_MS);
			if (generation !== this.generation)
				throw new ProductApiError("session_changed", 409);
			const frames = (buffer + chunk).replace(/\r\n/g, "\n").split("\n\n");
			buffer = frames.pop() ?? "";
			for (const frame of frames) {
				const event = streamFrame(frame);
				if (!event) continue;
				if (event.event === "error") {
					const failure = event.data as { code?: string; status?: number };
					throw new ProductApiError(
						failure.code || "request_failed",
						failure.status || 500,
					);
				}
				onEvent(event);
			}
		};
		try {
			const response = await this.transport(
				`${this.baseUrl.replace(/\/$/, "")}/api/v1${path}`,
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						Accept: "text/event-stream",
						Authorization: `Bearer ${token}`,
					},
					body: JSON.stringify(body),
					signal: controller.signal,
				},
			);
			if (generation !== this.generation)
				throw new ProductApiError("session_changed", 409);
			await refuseFailure(response);
			await this.clearCache();
			const reader = response.body?.getReader();
			if (!reader) {
				receive(`${await response.text()}\n\n`);
				return;
			}
			const decoder = new TextDecoder();
			for (;;) {
				const { done, value } = await reader.read();
				if (done) break;
				receive(decoder.decode(value, { stream: true }));
			}
			receive(`${decoder.decode()}\n\n`);
		} finally {
			clearTimeout(idle);
			signal?.removeEventListener("abort", abort);
			controller.abort();
		}
	}
	async request<T>(
		path: string,
		options: {
			method?: string;
			body?: unknown;
			cache?: boolean;
			public?: boolean;
			cacheKey?: string;
			signal?: AbortSignal;
		} = {},
	): Promise<T> {
		const method = options.method || "GET";
		if (!path.startsWith("/") || path.startsWith("//"))
			throw new Error("Invalid API path");
		const generation = this.generation;
		const token = this.token;
		const owner = options.public ? "public" : this.owner;
		if (!options.public && (!token || !owner))
			throw new ProductApiError("authentication_required", 401);
		const key = `davar-v2-cache/${owner}/${options.cacheKey || path}`;
		const controller = new AbortController();
		const abort = () => controller.abort();
		if (options.signal?.aborted) abort();
		else options.signal?.addEventListener("abort", abort);
		const timeout = setTimeout(abort, 35000);
		try {
			const response = await this.transport(
				`${this.baseUrl.replace(/\/$/, "")}/api/v1${path}`,
				{
					method,
					headers: {
						"Content-Type": "application/json",
						...(!options.public && token
							? { Authorization: `Bearer ${token}` }
							: {}),
					},
					...(options.body !== undefined
						? { body: JSON.stringify(options.body) }
						: {}),
					signal: controller.signal,
				},
			);
			if (!options.public && generation !== this.generation)
				throw new ProductApiError("session_changed", 409);
			await refuseFailure(response);
			if (method !== "GET") await this.clearCache();
			const result =
				response.status === 204 ? undefined : await response.json();
			if (options.cache && method === "GET") {
				this.keys.add(key);
				await this.storage.set(
					key,
					JSON.stringify({ saved_at: Date.now(), data: result }),
				);
			}
			return result as T;
		} catch (error) {
			// Authorization and validation failures never fall back to cached private data.
			if (
				!options.signal?.aborted &&
				options.cache &&
				(options.public || generation === this.generation) &&
				!(error instanceof ProductApiError)
			) {
				const stored = await this.storage.get(key);
				if (stored) {
					const entry = JSON.parse(stored);
					if (Date.now() - entry.saved_at <= 24 * 60 * 60 * 1000)
						return entry.data as T;
				}
			}
			throw error;
		} finally {
			clearTimeout(timeout);
			options.signal?.removeEventListener("abort", abort);
		}
	}
}
