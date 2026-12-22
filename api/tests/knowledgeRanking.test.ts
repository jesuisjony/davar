import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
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
