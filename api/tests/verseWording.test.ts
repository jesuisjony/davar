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

test("keeps a verse quoted once when the following sentence repeats its claim", () => {
	const item = verse("matthew", 5, 17, "Mateo 5:17", "Vine a completar.");
	const opening = "Mateo 5:17 dice “Vine a **completar**” [1].";
	const draft = opening + " Mateo 5:17 dice algo distinto [1].";
	expect(correctAttribution(draft, "Mateo 5:17", "es", [item])).toBe(opening);
});

test("replaces legacy wording even when sentence punctuation falls inside the quote", () => {
	const item = verse("john", 3, 5, "Juan 3:5", "La frase correcta.");
	const draft = 'Juan 3:5 conserva "Primera frase. Segunda frase" [1].';
	expect(correctAttribution(draft, "Juan 3:5", "es", [item])).toBe("Juan 3:5: «La frase correcta.» [1]");
});

test("a claim of identical wording must match both verses", () => {
	const first = verse("mark", 15, 34, "Marcos 15:34", "Primer clamor.");
	const second = verse("psalms", 22, 1, "Tehilim 22:1", "Otro clamor.", 2);
	const text = "Marcos 15:34 reproduce literalmente Tehilim 22:1 con las mismas palabras «Otro clamor» [2].";
	expect(correctAttribution(text, text, "es", [first, second])).toBe("Marcos 15:34: «Primer clamor.» [1] Tehilim 22:1: «Otro clamor.» [2]");
});

test("checks unquoted speech attributed to a verse range without rewriting narrative summaries", () => {
	const first = verse("mark", 15, 34, "Marcos 15:34", "El clamor original.");
	const second = verse("mark", 15, 35, "Marcos 15:35", "Una respuesta.", 2);
	const question = "Marcos 15:34‑35";
	const draft = "En Marcos 15:34‑35 se registra el clamor ¿Por qué me abandonas?";
	const summary = "En Marcos 15:34‑35 se registra un clamor y una respuesta [1] [2].";
	expect(correctAttribution(draft, question, "es", [first, second])).toBe("Marcos 15:34: «El clamor original.» [1] Marcos 15:35: «Una respuesta.» [2]");
	expect(correctAttribution(summary, question, "es", [first, second])).toBe(summary);
});

test("checks quoted wording in a range without a speech verb", () => {
	const john = verse("john", 3, 5, "Juan 3:5", "Texto del pasaje.");
	expect(correctAttribution("Juan 3:3‑8: «Otra versión» [1].", "Juan 3:5", "es", [john]))
		.toBe("Juan 3:5: «Texto del pasaje.» [1]");
});

test("keeps a quoted class note after two excerpts of the requested verse", () => {
	const item = verse("matthew", 5, 17, "Mateo 5:17", "Entonces dijo: Hoy vuelvo al camino.");
	const draft = [
		"Yehoshua dijo que “vuelvo al camino”. [1]",
		"- La frase literal es “Hoy vuelvo al camino”. [1]",
		"- La nota de la clase afirma que “el regreso es voluntario”. [4]",
	].join("\n");
	expect(correctAttribution(draft, "Mateo 5:17", "es", [item])).toBe(draft);
});

test("keeps the introduction when later bullets quote both verses with alternate spelling and punctuation", () => {
	const first = verse("matthew", 12, 39, "Mateo 12:39", "Verán la señal de Ionah.");
	const second = verse("matthew", 12, 40, "Mateo 12:40", "Esperen, luego regresen.", 2);
	const draft = [
		"Yehoshua dice que verán “la señal de Jonás”.",
		"- Mateo 12:39 muestra “Verán la señal de Jonás”【1†V】.",
		"- Mateo 12:40 dice «Esperen — luego regresen»【2†V】.",
	].join("\n");
	expect(correctAttribution(draft, "Mateo 12:39‑40", "es", [first, second])).toBe(draft);
});

test("repairs only the missing verse when a later range quotes the other verse", () => {
	const first = verse("john", 3, 5, "Juan 3:5", "Primera frase.");
	const second = verse("john", 3, 6, "Juan 3:6", "Segunda frase.", 2);
	const later = "Juan 3:5‑6 dice «Segunda frase» [2].";
	expect(correctAttribution('Yehoshua dijo "otra versión". ' + later, "Juan 3:5–6", "es", [first, second]))
		.toBe("Juan 3:5: «Primera frase.» [1] " + later);
});
