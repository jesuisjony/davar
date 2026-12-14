import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serveTthChapter } from "./tthChapter";

test("serves one Spanish chapter from the book file", async () => {
	const directory = await mkdtemp(join(tmpdir(), "davar-tth-"));
	try {
		await Bun.write(
			join(directory, "bereshit.json"),
			JSON.stringify({
				chapters: [
					{
						chapter: 1,
						title: "Principio",
						verses: [{ verse: 1, tth: "En el principio".padEnd(900, " ") }],
					},
					{
						chapter: 2,
						verses: [{ verse: 1, tth: "Fueron acabados" }],
					},
				],
			}),
		);
		const response = await serveTthChapter(
			new Request("http://localhost/api/tth-chapter/bereshit/1.json", {
				headers: { "Accept-Encoding": "gzip" },
			}),
			[directory],
		);
		expect(response?.status).toBe(200);
		expect(response?.headers.get("content-encoding")).toBe("gzip");
		if (!response) throw new Error("Expected a TTH chapter");
		const json = JSON.parse(
			new TextDecoder().decode(
				Bun.gunzipSync(new Uint8Array(await response.arrayBuffer())),
			),
		);
		expect(json.chapter).toBe(1);
		expect(json.title).toBe("Principio");
		expect(json.verses[0].tth.startsWith("En el principio")).toBe(true);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
});
