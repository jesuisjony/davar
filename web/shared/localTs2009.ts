import { join } from "node:path";
import { sliceTs2009Chapter } from "../../shared/chapterSlice";
import { compressedResponse, jsonResponse } from "./compressedResponse";
import { PRODUCTION_ORIGIN } from "./socialPreview";

/** Keep licensed text on the server, preferring local files when available. */
export async function serveLocalTs2009(
	request: Request,
	dataRoot: string,
	remoteOrigin = process.env.TS2009_API_ORIGIN ?? PRODUCTION_ORIGIN,
): Promise<Response | null> {
	const url = new URL(request.url);
	if (!url.pathname.startsWith("/api/ts2009/")) return null;
	if (request.method !== "GET" && request.method !== "HEAD") {
		return new Response("Method Not Allowed", {
			status: 405,
			headers: { Allow: "GET, HEAD" },
		});
	}

	let relativePath: string;
	try {
		relativePath = decodeURIComponent(
			url.pathname.slice("/api/ts2009/".length),
		);
	} catch {
		return new Response("Not Found", { status: 404 });
	}
	const segments = relativePath.split("/");
	if (
		!relativePath.endsWith(".json") ||
		segments.some(
			(segment) =>
				!/^[a-zA-Z0-9_.-]+$/.test(segment) ||
				segment === "." ||
				segment === "..",
		)
	) {
		return new Response("Not Found", { status: 404 });
	}

	const headers = new Headers({
		"Content-Type": "application/json; charset=utf-8",
		"Cache-Control": "public, max-age=300, must-revalidate",
		"X-Content-Type-Options": "nosniff",
	});
	const file = Bun.file(join(dataRoot, ...segments));
	if (await file.exists()) {
		return compressedResponse(
			request,
			new Uint8Array(await file.arrayBuffer()),
			headers,
		);
	}

	const chapterResponse = await serveTs2009ChapterSlice(
		request,
		relativePath,
		dataRoot,
		remoteOrigin,
		url.origin,
	);
	if (chapterResponse) return chapterResponse;

	if (!remoteOrigin || remoteOrigin === "off") {
		return new Response("Not Found", { status: 404 });
	}
	try {
		const upstream = new URL(
			`/api/ts2009/${segments.map(encodeURIComponent).join("/")}`,
			remoteOrigin,
		);
		if (upstream.origin === url.origin) {
			return new Response("TS2009 upstream must use a different origin", {
				status: 503,
			});
		}
		// Forward no browser cookies or credentials to the deployed endpoint.
		const response = await fetch(upstream, {
			method: request.method,
			signal: AbortSignal.timeout(15_000),
		});
		if (!response.ok) {
			return new Response("TS2009 translation is unavailable", {
				status: response.status === 404 ? 404 : 503,
			});
		}
		if (!response.headers.get("content-type")?.includes("application/json")) {
			return new Response("TS2009 upstream did not return JSON", {
				status: 502,
			});
		}
		const bytes =
			request.method === "HEAD"
				? new Uint8Array()
				: new Uint8Array(await response.arrayBuffer());
		return compressedResponse(request, bytes, headers);
	} catch {
		return new Response("TS2009 translation is unavailable", { status: 503 });
	}
}

const CHAPTER_FILE = /^([a-z0-9_]+)\/(\d+)\.json$/;

async function serveTs2009ChapterSlice(
	request: Request,
	relativePath: string,
	dataRoot: string,
	remoteOrigin: string,
	requestOrigin: string,
): Promise<Response | null> {
	const match = CHAPTER_FILE.exec(relativePath);
	if (!match) return null;

	const stem = match[1];
	const chapter = Number(match[2]);
	if (!stem || !Number.isFinite(chapter)) {
		return new Response("Not Found", { status: 404 });
	}

	const bookFile = Bun.file(join(dataRoot, `${stem}.json`));
	let payload: unknown;
	if (await bookFile.exists()) {
		payload = await bookFile.json();
	} else if (!remoteOrigin || remoteOrigin === "off") {
		return new Response("Not Found", { status: 404 });
	} else {
		const upstream = new URL(
			`/api/ts2009/${encodeURIComponent(stem)}.json`,
			remoteOrigin,
		);
		if (upstream.origin === requestOrigin) {
			return new Response("TS2009 upstream must use a different origin", {
				status: 503,
			});
		}
		try {
			const response = await fetch(upstream, {
				method: "GET",
				signal: AbortSignal.timeout(15_000),
			});
			if (!response.ok) {
				return new Response("TS2009 translation is unavailable", {
					status: response.status === 404 ? 404 : 503,
				});
			}
			if (!response.headers.get("content-type")?.includes("application/json")) {
				return new Response("TS2009 upstream did not return JSON", {
					status: 502,
				});
			}
			payload = await response.json();
		} catch {
			return new Response("TS2009 translation is unavailable", { status: 503 });
		}
	}

	const sliced = sliceTs2009Chapter(payload, chapter);
	if (!sliced) return new Response("Not Found", { status: 404 });
	return jsonResponse(request, sliced, "public, max-age=300, must-revalidate");
}
