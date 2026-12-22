import { expect, test } from "bun:test";
import { answer } from "../src/services/commentaryAnswer.js";
import type { ArticleSourceId, CorpusDigest } from "../src/services/knowledge/corpus.js";
import { referencedVerses } from "../src/services/verseSearch.js";

async function ask(question: string, title: string, text: string, draft: string, retry = draft) {
	const prompts: string[] = [];
	const result = await answer({ question, locale: "es", reference: null, history: [] }, {
		index: {
			revision: "fixture",
			digest: "fixture" as CorpusDigest,
			passages: () => [],
			source: () => null,
			evidence: () => [{
				n: 1, role: "passage", text,
				source: { kind: "article", sourceId: "fixture" as ArticleSourceId, title, attribution: "", section: null, url: "" },
			}],
		},
		complete: async ({ purpose, messages }) => {
			if (purpose === "rewrite") return '{"lang":"es","queries":[]}';
			prompts.push(messages.at(-1)!.content);
			return prompts.length === 1 ? draft : retry;
		},
	});
	if (result.kind !== "answered") throw new Error(result.kind);
	return { ...result, prompts };
}

const question = "¿Qué relación hay entre Tehilim 22 y la crucifixión?";

test("Q37 removes unsupported quotes after one retry and preserves normalized matches", async () => {
	const result = await ask(question, "Marcos 15", "El clamor, del justo. שָׁלוֹם לָכֶם",
		'El texto dice «despreciable corona», “burlona vestidura”, "mira del clamor", „el clamor del justo” y «שלום לכם» [1].');
	expect(result.prompts).toHaveLength(2);
	expect(result.prompts[1]).toContain("exact");
	expect(result.text).toBe("El texto dice despreciable corona, burlona vestidura, mira del clamor, „el clamor del justo” y «שלום לכם» [1].");
});

test("keeps an exact quote supplied on retry", async () => {
	const corrected = "El texto dice «el clamor del justo» [1].";
	const result = await ask(question, "Marcos 15", "El clamor del justo", "El texto dice «una frase inventada» [1].", corrected);
	expect(result.text).toBe(corrected);
});

test("Q14 identifies Mishlei as related when Rut is absent", async () => {
	const result = await ask("¿Qué enseña el libro de Rut sobre el goel (redentor)?", "Mishlei 23:10-11",
		"El redentor protege la herencia.", "El libro de Rut enseña que el redentor protege la herencia [1].");
	expect(result.text).toMatch(/no .*Rut/i);
	expect(result.text).toMatch(/relacionad/i);
	expect(result.text).not.toContain("Rut enseña");
	expect(result.citations[0]?.title).toBe("Mishlei 23:10-11");
});

test("Q56 restores the requested verse instead of assigning Ivrim to Devarim", async () => {
	const result = await ask("¿Qué significa la circuncisión del corazón en Devarim 10:16?", "Devarim 30",
		"Ivrim 10:16: poner su Torah en la boca y el corazón", "En Deuteronomio 10:16 Elohim promete poner su Torah en la boca y el corazón para que se haga [2].");
	expect(result.text).toContain(referencedVerses("Devarim 10:16", "es")[0]!.text);
	expect(result.citations[0]?.kind).toBe("scripture");
});

test("a quote found in another passage cannot stand in for the named verse", async () => {
	const result = await ask("¿Qué dice Devarim 10:16?", "Ivrim 10:16", "Una frase de otra fuente",
		"Devarim 10:16 dice «una frase de otra fuente» [2].");
	expect(result.text).toContain(referencedVerses("Devarim 10:16", "es")[0]!.text);
	expect(result.citations[0]?.kind).toBe("scripture");
});

test("preserves a supported book attribution and exact quote without retry", async () => {
	const draft = "El libro de Rut enseña «una lección de fidelidad» [1].";
	const result = await ask("¿Qué enseña el libro de Rut?", "Rut 1", "Una lección de fidelidad.", draft);
	expect(result.text).toBe(draft);
	expect(result.prompts).toHaveLength(1);
});
