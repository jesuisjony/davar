import { sliceTs2009Chapter } from "../../../../shared/chapterSlice";

type Ts2009BucketObject = {
	body: ReadableStream<Uint8Array> | null;
	httpEtag?: string;
};

type Ts2009Context = {
	request: Request;
	params: { path?: string | string[] };
	env: {
		TS2009_BUCKET: {
			get: (key: string) => Promise<Ts2009BucketObject | null>;
		};
	};
};

const buildJsonHeaders = (etag?: string): Headers => {
	const headers = new Headers({
		"Cache-Control": "public, max-age=300, s-maxage=3600",
		"Content-Type": "application/json; charset=utf-8",
		"X-Content-Type-Options": "nosniff",
	});

	if (etag) {
		headers.set("ETag", etag);
	}

	return headers;
};

const normalizeObjectKey = (
	pathValue: string | string[] | undefined,
): string | null => {
	const rawSegments = Array.isArray(pathValue)
		? pathValue
		: typeof pathValue === "string" && pathValue.length > 0
			? pathValue.split("/")
			: [];
	const segments = rawSegments
		.flatMap((segment) => segment.split("/"))
		.map((segment) => segment.trim())
		.filter(Boolean);

	if (segments.length === 0) {
		return null;
	}

	if (segments.some((segment) => segment === "." || segment === "..")) {
		return null;
	}

	return segments.join("/");
};

const handleGet = async (context: Ts2009Context): Promise<Response> => {
	const objectKey = normalizeObjectKey(context.params.path);
	if (!objectKey) {
		return new Response("Not Found", { status: 404 });
	}

	const bucket = context.env?.TS2009_BUCKET;
	if (!bucket || typeof bucket.get !== "function") {
		return new Response("TS2009 bucket binding is not configured", {
			status: 503,
		});
	}

	let object: Ts2009BucketObject | null;
	try {
		object = await bucket.get(objectKey);
	} catch {
		return new Response("TS2009 bucket read failed", { status: 503 });
	}

	if (!object?.body) {
		const sliced = await sliceChapterFromBook(bucket, objectKey);
		if (sliced) {
			return new Response(JSON.stringify(sliced), {
				status: 200,
				headers: buildJsonHeaders(),
			});
		}
		return new Response("Not Found", { status: 404 });
	}

	const ifNoneMatch = context.request.headers.get("if-none-match");
	if (ifNoneMatch && object.httpEtag && ifNoneMatch === object.httpEtag) {
		return new Response(null, {
			status: 304,
			headers: buildJsonHeaders(object.httpEtag),
		});
	}

	return new Response(object.body, {
		status: 200,
		headers: buildJsonHeaders(object.httpEtag),
	});
};

const CHAPTER_FILE = /^([a-z0-9_]+)\/(\d+)\.json$/;

const sliceChapterFromBook = async (
	bucket: Ts2009Context["env"]["TS2009_BUCKET"],
	objectKey: string,
): Promise<{ chapter: number; verses: Record<string, string> } | null> => {
	const match = CHAPTER_FILE.exec(objectKey);
	if (!match) return null;
	let book: Ts2009BucketObject | null;
	try {
		book = await bucket.get(`${match[1]}.json`);
	} catch {
		return null;
	}
	if (!book?.body) return null;
	let payload: unknown;
	try {
		payload = JSON.parse(await new Response(book.body).text());
	} catch {
		return null;
	}
	return sliceTs2009Chapter(payload, Number(match[2]));
};

export const onRequest = async (context: Ts2009Context): Promise<Response> => {
	if (context.request.method !== "GET" && context.request.method !== "HEAD") {
		return new Response("Method Not Allowed", {
			status: 405,
			headers: { Allow: "GET, HEAD" },
		});
	}

	const response = await handleGet(context);
	if (context.request.method === "HEAD") {
		return new Response(null, {
			status: response.status,
			headers: response.headers,
		});
	}

	return response;
};
