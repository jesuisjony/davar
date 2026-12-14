import { join } from "node:path";
import { sliceTthChapter } from "../../shared/chapterSlice";
import { jsonResponse } from "./compressedResponse";

const CHAPTER_PATH = /^\/api\/tth-chapter\/([a-z0-9_]+)\/(\d+)\.json$/;

export async function serveTthChapter(
	request: Request,
	directories: string[],
): Promise<Response | null> {
	const url = new URL(request.url);
	const match = CHAPTER_PATH.exec(url.pathname);
	if (!match) return null;
	if (request.method !== "GET" && request.method !== "HEAD") {
		return new Response("Method Not Allowed", {
			status: 405,
			headers: { Allow: "GET, HEAD" },
		});
	}

	const bookId = match[1];
	const chapter = Number(match[2]);
	if (!bookId || !Number.isFinite(chapter)) {
		return new Response("Not Found", { status: 404 });
	}

	for (const directory of directories) {
		const file = Bun.file(join(directory, `${bookId}.json`));
		if (!(await file.exists())) continue;
		const sliced = sliceTthChapter(await file.json(), chapter);
		if (!sliced) return new Response("Not Found", { status: 404 });
		return jsonResponse(
			request,
			sliced,
			"public, max-age=86400, must-revalidate",
		);
	}

	return new Response("Not Found", { status: 404 });
}
