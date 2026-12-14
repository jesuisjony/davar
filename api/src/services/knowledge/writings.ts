import { join } from "node:path";
import { z } from "zod";
import type { Writing, WritingSourceId } from "./corpus.js";

const manifestSchema = z.object({
	writings: z.record(
		z.string().regex(/^[^/\\]+\.txt$/i),
		z.object({
			title: z.string().trim().min(1),
			url: z.string().url().regex(/^https?:\/\//i),
			attribution: z.string().trim().min(1),
		}),
	),
});

const study = /^(?:={3,}[ \t]+)?={3,}[ \t]+ESTUDIO(?:[ \t]+([^:\n]+))?:[ \t]*(.+?)[ \t]+={3,}[ \t\n]*Archivo original:[^\n]*$/gm;

function slug(value: string): string {
	return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
}

export async function readWritings(dir: string): Promise<Writing[]> {
	const parsed = manifestSchema.safeParse(await Bun.file(join(dir, "manifest.json")).json());
	if (!parsed.success || !Object.keys(parsed.data.writings).length) throw new Error("Invalid or empty writings manifest");
	const writings: Writing[] = [];
	for (const [path, meta] of Object.entries(parsed.data.writings)) {
		const text = (await Bun.file(join(dir, path)).text()).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
		const markers = [...text.matchAll(study)];
		const file = slug(path.slice(0, -4));
		if (!file) throw new Error("Writing filename must contain letters or numbers");
		for (const [i, marker] of (markers.length ? markers : [null]).entries()) {
			const title = marker ? marker[2]!.trim() : meta.title;
			const id = marker ? `${file}-${slug(marker[1] ?? title)}` : file;
			const body = text.slice(marker ? marker.index + marker[0].length : 0, markers[i + 1]?.index).trim();
			if (!title || !body) throw new Error("Empty writing title or body");
			const sourceId = `writing:${id}` as WritingSourceId;
			const { url, attribution } = meta;
			const sha256 = new Bun.CryptoHasher("sha256").update(JSON.stringify([sourceId, title, url, attribution])).update(body).digest("hex");
			writings.push({ kind: "writing", sourceId, path, title, url, attribution, body, sha256 });
		}
	}
	return writings;
}
