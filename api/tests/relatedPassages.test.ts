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
