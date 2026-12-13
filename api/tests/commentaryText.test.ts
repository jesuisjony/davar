import { expect, test } from "bun:test";
import { checkAnswer } from "../src/services/commentaryAnswer.js";
import {
	answerLocale,
	answerSystem,
	classifyQuestion,
	COMMENTARY_PROMPT_VERSION,
	parseRewrite,
	REWRITE_SYSTEM,
	termVariants,
	TERMS,
} from "../src/services/commentaryText.js";

test("answer prompts carry every preferred spelling from the terms table", () => {
	const system = answerSystem("objection", "en");
	for (const term of Object.values(TERMS)) expect(system).toContain(term.use);
});

test("non-preferred spellings, doubled consonants and missing accents are flagged", () => {
	expect(termVariants("Jesús habló de Abba, del Shabbat y de la Torá; Aba sin acento.")).toEqual([
		"Jesús",
		"Abba",
		"Aba",
		"Torá",
		"Shabbat",
	]);
	expect(termVariants("Yehoshua llamó Abá al Padre, guardó el Shabat y enseñó la Torah.")).toEqual([]);
});

test("a question about what a verse means is not answered as an objection", () => {
	expect(classifyQuestion("¿Qué significa Juan 3:16?")).toBe("definition");
	expect(classifyQuestion("What does Genesis 1:1 mean?")).toBe("definition");
	expect(classifyQuestion("¿Qué dice Romanos 14 sobre la comida?")).toBe("general");
	expect(classifyQuestion("Romans 6:14 says we are not under law but under grace.")).toBe("objection");
	expect(classifyQuestion("¿Jesús abolió la Torá en la cruz?")).toBe("objection");
});

test("the question's own language wins over the app language", () => {
	expect(answerLocale("en", "¿Estamos bajo la gracia?")).toBe("es");
	expect(answerLocale("es", "What is the Son of Man?")).toBe("en");
	expect(answerLocale("es", "שבת?")).toBe("he");
	expect(answerLocale("es", "Abá?")).toBe("es");
	expect(answerLocale("he", "Shabat?")).toBe("he");
});

test("a citation range becomes one marker per passage", () => {
	const check = checkAnswer("Yehoshua cumple la Torah y no la anula según la enseñanza [1-3].", 3, "es");
	expect(check.text).toContain("[1][2][3]");
	expect(check.badMarkers).toBe(0);
});

test("empty bullets leave only the sentence about missing evidence", () => {
	const sentence = "El material presentado no aborda la cuestión de si Abá y Yehoshua son dos personas distintas o una misma persona.";
	const check = checkAnswer(`${sentence}\n-\n-\n-`, 1, "es");
	expect(check.text).toBe(sentence);
	expect(check.defects).toEqual(["no_citations"]);
});

test("only bullets with content contribute citations", () => {
	const check = checkAnswer("  * [9]\r\n- Uno [1].\r\n  • 【2】  \r\n- [1, 2]\r\n* Dos [2].", 2, "es");
	expect(check.text).toBe("- Uno [1].\r\n* Dos [2].");
	expect(check.defects).toEqual([]);
});

test("rewrites connect Christian questions to the corpus terms and verses", () => {
	for (const term of ["Jesús", "Trinidad", "Abba y Yehoshua", "ejad", "Juan 10", "divinidad"]) {
		expect(REWRITE_SYSTEM).toContain(term);
	}
});

test("rewrites search the whole expression and its components and retain seven queries", () => {
	expect(REWRITE_SYSTEM).toContain("4-7 queries");
	expect(REWRITE_SYSTEM).toContain("whole phrase");
	expect(REWRITE_SYSTEM).toContain("separate queries for the theological meaning of each key word or root");
	const queries = ["reino de Dios", "reino celestial", "reino divino", "reino de Elohim", "reino eterno", "significado de reino", "significado de Elohim"];
	expect(parseRewrite(JSON.stringify({ queries: [...queries, "extra"] }))).toEqual(queries);
});

test("missing evidence overrides the usual answer outline", () => {
	for (const kind of ["definition", "objection", "general"] as const) {
		const system = answerSystem(kind, "es");
		expect(system).toContain("only one sentence stating what is missing, with no bullet list");
		expect(system).toContain("Never emit empty bullets");
	}
});

test("v3 answers explain component meanings only from cited teachings", () => {
	expect(COMMENTARY_PROMPT_VERSION).toBe("grounded-knowledge-v3");
	for (const kind of ["definition", "general"] as const) {
		const system = answerSystem(kind, "en");
		expect(system).toContain("theological meaning of each key word or root only when a numbered article [A] or transcript [T] states it");
		expect(system).toContain("Prefer articles [A] over transcripts [T] when both say the same thing");
		expect(system).toContain("Every sentence ends with at least one [n]");
		expect(system).toContain("At most 150 words");
	}
});

test("only answers beyond 175 words trigger a length retry", () => {
	const answer = "The teaching explains the passage [1]. ".repeat(35);
	expect(checkAnswer(answer, 1, "en").defects).toEqual([]);
	expect(checkAnswer("Here " + answer, 1, "en").defects).toEqual(["too_long"]);
});
