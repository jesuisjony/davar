import { sliceTthChapter } from "../../../../shared/chapterSlice";

type TthChapterContext = {
	request: Request;
	params: { path?: string | string[] };
};

const normalizePath = (pathValue: string | string[] | undefined): string => {
	const rawSegments = Array.isArray(pathValue)
		? pathValue
		: typeof pathValue === "string" && pathValue.length > 0
			? pathValue.split("/")
			: [];
	return rawSegments
		.flatMap((segment) => segment.split("/"))
		.map((segment) => segment.trim())
		.filter(Boolean)
		.join("/");
};

const CHAPTER_FILE = /^([a-z0-9_]+)\/(\d+)\.json$/;

export const onRequest = async (
	context: TthChapterContext,
): Promise<Response> => {
	if (context.request.method !== "GET" && context.request.method !== "HEAD") {
		return new Response("Method Not Allowed", {
			status: 405,
			headers: { Allow: "GET, HEAD" },
		});
	}

	const match = CHAPTER_FILE.exec(normalizePath(context.params.path));
	if (!match) return new Response("Not Found", { status: 404 });

	const bookUrl = new URL(`/data/tth/${match[1]}.json`, context.request.url);
	let upstream: Response;
	try {
		upstream = await fetch(bookUrl);
	} catch {
		return new Response("Not Found", { status: 404 });
	}
	if (!upstream.ok) return new Response("Not Found", { status: 404 });

	const sliced = sliceTthChapter(await upstream.json(), Number(match[2]));
	if (!sliced) return new Response("Not Found", { status: 404 });

	const headers = {
		"Cache-Control": "public, max-age=86400, must-revalidate",
		"Content-Type": "application/json; charset=utf-8",
		"X-Content-Type-Options": "nosniff",
	};
	if (context.request.method === "HEAD") {
		return new Response(null, { status: 200, headers });
	}
	return Response.json(sliced, { headers });
};
