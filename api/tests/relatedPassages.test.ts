import { expect, test } from "bun:test";
import { relatedPassages } from "../src/services/attribution.js";
import type { ArticleSourceId } from "../src/services/knowledge/corpus.js";

test("Q14 cites distinct related sentences from their original sources", () => {
	const question = "¿Qué enseña el libro de Rut sobre el goel (redentor)?";
	const source = { kind: "article", sourceId: "fixture" as ArticleSourceId, title: "Mishlei", attribution: "", section: null, url: "" } as const;
	const result = relatedPassages(question, "es", [
		{ n: 2, role: "passage", source, text: "El goel protege la herencia. Otra idea sin relación." },
		{ n: 4, role: "passage", source, text: "El goel protege la herencia. El redentor defiende al huérfano." },
	]);
	expect(result).toBe("Las fuentes citadas no cubren Rut. Pasajes relacionados: El goel protege la herencia. [2] El redentor defiende al huérfano. [4]");
});

test("missing book coverage prefers the topical study and the passage quoting its gloss", () => {
	const source = { kind: "article", sourceId: "fixture" as ArticleSourceId, attribution: "", section: null, url: "" } as const;
	const result = relatedPassages("¿Qué enseña el libro de Rut sobre el goel (redentor)?", "es", [
		{ n: 1, role: "card", source: { ...source, title: "Mishlei 23" }, text: "Un redentor protege los límites." },
		{ n: 2, role: "passage", source: { ...source, title: "Devarim 25 y el goel" }, text: "El goel es un redentor." },
		{ n: 3, role: "passage", source: { ...source, title: "Vayikra 25" }, text: "La norma de Vayikra 25:25. El texto menciona «un redentor»." },
	]);
	expect(result).toContain("la TTH no incluye Rut");
	expect(result).toContain("Devarim 25: El goel es un redentor. [2]");
	expect(result).toContain("Vayikra 25:25: El texto menciona «un redentor». [3]");
	expect(result).not.toContain("Mishlei");
});
