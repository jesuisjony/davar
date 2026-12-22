import { expect, test } from "bun:test";
import { cpSync, mkdtempSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readShaulCheckout, readWritings } from "../src/services/knowledge/corpus";
import { indexFromDocuments } from "../src/services/knowledge/index";

const root = join(import.meta.dir, "fixtures");
const snapshot = await readShaulCheckout(join(root, "shaul"));
const writings = await readWritings(join(root, "writings"));
const index = indexFromDocuments(
	{ ...snapshot, documents: [...snapshot.documents, ...writings] },
	mkdtempSync(join(tmpdir(), "ranking-")),
	"fixture",
);

test("editorial checks cannot match a passage", () => {
	expect(index.passages(["Cotejar"])).toEqual([]);
});

test("a named chapter gets its canonical card ahead of raw writing hits", () => {
	const items = index.evidence({ question: "Romans 6 and pomegranates", queries: [], reference: null });
	expect(items[0]?.source.sourceId).toBe("shaul:content/besorah/romanos_6_gracia");
	expect(items.some(({ source }) => source.kind === "writing")).toBe(true);
});

test("a comparison follows the most cited chapter of the other book even without a rewrite or conclusion", async () => {
	const dir = mkdtempSync(join(tmpdir(), "comparison-"));
	const notes = join(dir, "content", "besorah");
	cpSync(join(root, "shaul"), dir, { recursive: true });
	for (const [slug, thesis] of [
		["romanos_6", "Ivrim 5:1 and Ivrim 9:7 and Ivrim 9:12"],
		["hebreos_5", "Priesthood"],
		["hebreos_9", "Sanctuary"],
	] as const) {
		writeFileSync(join(notes, slug + ".md"), `---\ntitle: "${slug}"\ntags: []\n---\n\n# Tesis\n\n${thesis}\n\n## Study\n\n${"Study material. ".repeat(35)}`);
	}
	const comparison = indexFromDocuments(await readShaulCheckout(dir), dir, "fixture");
	const evidence = comparison.evidence({ question: "Compare Romans 6 and Hebrews", queries: [], reference: null });
	const cards = evidence.filter((item) => item.role === "card");
	expect(cards.map((item) => item.source.title)).toContain("romanos_6");
	expect(cards.map((item) => item.source.title)).toContain("hebreos_9");
	expect(cards.find((item) => item.source.title === "hebreos_9")?.text).toBe("Tesis: Sanctuary");
});

test("a speaker is distinct from a book unless its chapter is also requested", async () => {
	const dir = mkdtempSync(join(tmpdir(), "speaker-"));
	cpSync(join(root, "shaul"), dir, { recursive: true });
	const folder = join(dir, "content", "besorah");
	renameSync(join(folder, "romanos_6_gracia.md"), join(folder, "juan_6_gracia.md"));
	const notes = indexFromDocuments(await readShaulCheckout(dir), dir, "fixture");
	const ids = (question: string) => notes.passages([question, "Juan 6"]).map(({ source }) => String(source.sourceId));
	const note = "shaul:content/besorah/juan_6_gracia";
	expect(ids("¿Qué dice Juan en Mateo 3:11?")).not.toContain(note);
	expect(ids("¿Qué dice Juan en Mateo 3:11 y en Juan 6?")).toContain(note);
});

test("Yaakov 2 finds Santiago verse tags in topical notes across rewrites", async () => {
	const dir = mkdtempSync(join(tmpdir(), "chapter-"));
	cpSync(join(root, "shaul"), dir, { recursive: true });
	const folder = join(dir, "content", "besorah");
	for (const [slug, text] of [["study", "#santiago_2_17"], ["other", "fe y obras"]] as const) {
		writeFileSync(join(folder, slug + ".md"), `---\ntitle: "${slug}"\ntags: []\n---\n\n# Tesis\n\nGeneral thesis\n\n## Study\n\n${text} ${"Study material. ".repeat(35)}`);
	}
	const notes = indexFromDocuments(await readShaulCheckout(dir), dir, "fixture");
	for (const queries of [[], ["fe y obras"], ["Juan 14"]]) {
		const items = notes.evidence({ question: "¿Qué dice Yaakov 2 sobre la fe y las obras?", queries, reference: null });
		expect(items[0]?.source.title).toBe("study");
	}
});

test("a rewrite naming the last chapter finds the study covering the range", async () => {
	const dir = mkdtempSync(join(tmpdir(), "range-"));
	cpSync(join(root, "shaul"), dir, { recursive: true });
	const file = join(dir, "content", "besorah", "bereshit_2_3_jardin.md");
	writeFileSync(file, '---\ntitle: "Bereshit 2–3: jardín"\ntags: []\n---\n\n# Tesis\n\nEl árbol.\n\n## Study\n\n' + "Study material. ".repeat(35));
	const notes = indexFromDocuments(await readShaulCheckout(dir), dir, "fixture");
	const items = notes.evidence({ question: "¿Dónde aparece el fruto?", queries: ["Bereshit 3"], reference: null });
	expect(items[0]?.role).toBe("card");
	expect(items[0]?.source.title).toBe("Bereshit 2–3: jardín");
});
