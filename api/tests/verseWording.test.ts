import { expect, test } from "bun:test";
import { correctAttribution } from "../src/services/attribution.js";
import type { WritingSourceId } from "../src/services/knowledge/corpus.js";
import type { EvidenceItem } from "../src/services/knowledge/index.js";

function verse(bookId: string, chapter: number, verse: number, title: string, text: string, n = 1): EvidenceItem {
	return {
		n, text, role: "passage",
		source: { kind: "scripture", sourceId: title, title, bookId, chapter, verse, url: "", attribution: "" },
	};
}

test("uses the named chapter for unquoted wording and a translation credited to another passage", () => {
	const mark = verse("mark", 15, 34, "Marcos 15:34", "El clamor original.");
	const psalm = verse("psalms", 22, 1, "Tehilim 22:1", "Otro clamor.", 2);
	for (const draft of ["El versículo de Marcos reproduce «Otro clamor» [2].", "Marcos 15 conserva un clamor distinto [2].", "Marcos 15 lo vierte «Otro clamor» [2]."]) {
		expect(correctAttribution(draft, "Tehilim 22:1 y Marcos 15:34", "es", [mark, psalm])).toBe("Marcos 15:34: «El clamor original.» [1]");
	}
});

test("prefers requested TTH verses to a legacy quote without an inline reference", () => {
	const first = verse("john", 3, 5, "Juan 3:5", "Primera frase.");
	const second = verse("john", 3, 6, "Juan 3:6", "Segunda frase.", 2);
	const draft = 'Yehoshua dice que "la antigua frase" [3].';
	const legacy: EvidenceItem = { n: 3, role: "passage", text: "la antigua frase", source: {
		kind: "writing", sourceId: "writing:fixture" as WritingSourceId, title: "Legacy", section: "", url: "", attribution: "",
	} };
	const items = [first, second, legacy];
	expect(correctAttribution(draft, "Juan 3:5–6", "es", items)).toBe("Juan 3:5: «Primera frase.» [1] Juan 3:6: «Segunda frase.» [2]");
	const commentary = 'La nota comenta "la antigua frase" [3].';
	expect(correctAttribution(commentary, "Juan 3:5–6", "es", items)).toBe(commentary);
});
