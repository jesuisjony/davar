import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readShaulCheckout } from "../src/services/knowledge/corpus";
import { indexFromDocuments, RETRIEVAL } from "../src/services/knowledge/index";

test("a verse at the start of a retrieved window keeps its book without duplicating the section", async () => {
	const snapshot = await readShaulCheckout(join(import.meta.dir, "fixtures", "shaul"));
	const note = snapshot.documents.find((doc) => doc.kind === "article")!;
	const { words, overlap } = RETRIEVAL.articleWindow;
	const section = `## Study\n${"context ".repeat(words - overlap - 3)}Ivrim 10:16: ${"sample ".repeat(overlap)}covenant`;
	const body = `# Tesis\n\nStudy\n\n${section}`;
	const index = indexFromDocuments(
		{ ...snapshot, documents: [{ ...note, body }] },
		mkdtempSync(join(tmpdir(), "knowledge-chunks-")),
		"fixture",
	);
	expect(index.passages(["covenant"])[0]?.text).toContain("Ivrim 10:16:");
	expect(index.source(note.sourceId, "Study")?.text).toBe(section.replace("\n", " "));
});
