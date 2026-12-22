import { expect, test } from "bun:test";
import { answer } from "../src/services/commentaryAnswer.js";

test("keeps a bare denial when a retry still lacks citations", async () => {
	const result = await answer({
		question: "¿Se menciona esto en Devarim 10:16?", locale: "es", reference: null, history: [],
	}, { index: null, complete: async () => "No." });
	expect(result).toMatchObject({ kind: "answered", text: "No.", citations: [] });
});

test("Q24 and Q70 keep denials and missing evidence reports uncited", async () => {
	for (const [locale, text] of [
		["es", "Lo que dice Yaakov 2 acerca de la fe y las obras no está presente en la evidencia suministrada."],
		["es", "No hay ninguno de los pasajes citados que informe sobre lo que Yaakov 2 dice."],
		["es", "No. Falta evidencia en los textos citados."],
		["es", "No, ningún capítulo indica eso."],
		["es", "No aparece en ningún versículo."],
		["en", "It is not present in the evidence."],
		["fr", "Cela n’est pas présent dans les preuves."],
		["en", "No. None of the cited passages mention this."],
		["en", "This does not appear in any verse."],
		["fr", "Non. Aucun des passages cités ne le mentionne."],
		["fr", "Cela ne figure dans aucun verset."],
	] as const) {
		const result = await answer({
			question: "Devarim 10:16?", locale, reference: null, history: [],
		}, { index: null, complete: async () => text });
		expect(result).toMatchObject({ kind: "answered", text, citations: [] });
	}
});

test("a bare denial cannot excuse a separate uncited claim", async () => {
	const result = await answer({
		question: "Devarim 10:16?", locale: "es", reference: null, history: [],
	}, { index: null, complete: async () => "No. Mateo dice lo contrario." });
	expect(result.kind).toBe("rejected");
});

test("Q70 keeps a denial alongside uncited context in Spanish", async () => {
	const denial = "No, ningún capítulo de Bereshit indica que el fruto prohibido fuera una manzana.";
	const context = "Bereshit 2‑3 describe el árbol del conocimiento y la prohibición.";
	const conclusion = "La evidencia de la nota no menciona ningún tipo de fruta específica.";
	const result = await answer({
		question: "¿Qué capítulo de Bereshit 2:16 indica que el fruto prohibido era una manzana?", locale: "es", reference: null, history: [],
	}, { index: null, complete: async () => `${denial} **In context:** ${context} **Conclusion:** ${conclusion}` });
	expect(result).toMatchObject({ kind: "answered", text: `${denial} ${context} ${conclusion}`, citations: [] });
});

test("a contrast after a denial must not introduce an unsupported claim", async () => {
	const denial = "No, ningún capítulo de Bereshit indica que fuera una manzana.";
	const context = "Bereshit describe el árbol, pero la evidencia de la nota no menciona el tipo de fruta.";
	const reply = (text: string) => answer({
		question: "¿Qué dice Bereshit 2:16?", locale: "es", reference: null, history: [],
	}, { index: null, complete: async () => text });
	expect((await reply(denial + " " + context)).kind).toBe("answered");
	expect((await reply(denial + " Pero era una pera.")).kind).toBe("rejected");
	expect((await reply(denial + " El texto sostiene que era una pera.")).kind).toBe("rejected");
});
