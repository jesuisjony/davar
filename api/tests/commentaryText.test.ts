import { expect, test } from "bun:test";
import { checkAnswer } from "../src/services/commentaryAnswer.js";
import {
	answerEvidenceText,
	answerLocale,
	answerSystem,
	classifyQuestion,
	COMMENTARY_INSTRUCTIONS,
	COMMENTARY_PROMPT_VERSION,
	dropEditorial,
	isEditorial,
	parseRewrite,
	REWRITE_SYSTEM,
	termVariants,
	TERMS,
	wordLimit,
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
	expect(classifyQuestion("Que sginifica ben ha elohim?")).toBe("definition");
	expect(classifyQuestion("מה פירוש בן האלהים?")).toBe("definition");
	expect(classifyQuestion("¿Qué dice Romanos 14 sobre la comida?")).toBe("general");
	expect(classifyQuestion("Romans 6:14 says we are not under law but under grace.")).toBe("objection");
	expect(classifyQuestion("¿Jesús abolió la Torá en la cruz?")).toBe("objection");
	expect(classifyQuestion("Pablo dice que la ley ya no aplica")).toBe("objection");
	expect(classifyQuestion("Romanos dice que la Torá fue abolida")).toBe("objection");
	expect(classifyQuestion("¿Por qué la ley ya no aplica?")).toBe("general");
	expect(classifyQuestion("El que dijo que mató a Shaul rey de Israel, ¿de dónde era?")).toBe("narrative");
	expect(classifyQuestion("The man who said he killed Saul king of Israel, where was he from?")).toBe("narrative");
	expect(classifyQuestion("¿Quién mató a Goliat?")).toBe("narrative");
	expect(classifyQuestion("Who killed Goliath?")).toBe("narrative");
	expect(classifyQuestion("¿Quién sumergió a Yeshúa?")).toBe("narrative");
	expect(classifyQuestion("Who immersed Yeshua?")).toBe("narrative");
	expect(classifyQuestion("¿A qué ciudad envió YHWH a Ionah?")).toBe("narrative");
	expect(classifyQuestion("What city was Jonah sent to?")).toBe("narrative");
	expect(classifyQuestion("¿Quién es Yehoshua?")).toBe("definition");
});

test("the question language survives quotes from another script", () => {
	expect(answerLocale("en", "¿Qué enseña Devarim 8 sobre recordar a יהוה en tiempos de abundancia?")).toBe("es");
	expect(answerLocale("he", "¿Qué dice el libro de Abdías en el capítulo 3, versículo 7 sobre el día de יהוה?")).toBe("es");
	expect(answerLocale("en", "¿Qué es שַׁבָּת?")).toBe("es");
	expect(answerLocale("es", "What is שבת?")).toBe("en");
	expect(answerLocale("es", "Que signifie שבת ?")).toBe("fr");
	expect(answerLocale("es", "מה המשמעות של Shabbat?")).toBe("he");
});

test("the question's own language wins over the app language", () => {
	expect(answerLocale("en", "¿Estamos bajo la gracia?")).toBe("es");
	expect(answerLocale("es", "What is the Son of Man?")).toBe("en");
	expect(answerLocale("es", "שבת?")).toBe("he");
	expect(answerLocale("es", "Abá?")).toBe("es");
	expect(answerLocale("he", "Shabat?")).toBe("he");
	expect(answerLocale("en", "Que sginifica ben ha elohim?")).toBe("es");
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
	for (const kind of ["definition", "objection", "general", "narrative"] as const) {
		const system = answerSystem(kind, "es");
		expect(system).toContain("only one sentence stating what is missing, with no bullet list");
		expect(system).toContain("Never emit empty bullets");
	}
});

test("definition answers include a cited breakdown, usage and the teacher's reading", () => {
	expect(COMMENTARY_PROMPT_VERSION).toBe("grounded-knowledge-v7");
	const definition = answerSystem("definition", "es");
	expect(definition).toContain("Word breakdown");
	expect(definition).toContain("Tanaj or Besorah");
	expect(definition).toContain("Teacher's reading");
	expect(definition).toContain("At most 220 words");
	expect(definition).toContain("Never write Abba, Aba");
	expect(definition).not.toContain("dictionary gloss alone does not explain");
	expect(definition).toContain("misspelled");
	const general = answerSystem("general", "en");
	expect(general).toContain("At most 150 words");
	expect(general).toContain("Every sentence ends with at least one [n]");
	expect(general).toContain("Omit study to-dos");
});

test("only answers beyond 175 words trigger a length retry", () => {
	const answer = "The teaching explains the passage [1]. ".repeat(35);
	expect(checkAnswer(answer, 1, "en").defects).toEqual([]);
	expect(checkAnswer("Here " + answer, 1, "en").defects).toEqual(["too_long"]);
	expect(wordLimit("definition")).toBe(220);
	expect(checkAnswer("Here " + answer, 1, "en", wordLimit("definition")).defects).toEqual([]);
});

test("answers use Abá and drop class verification notes", () => {
	const note = "La clase aún debe verificar la exactitud de los términos griegos y arameos relacionados con Abba [1].";
	const check = checkAnswer(`Abá es la fuente del amor [1]. ${note}`, 1, "es");
	expect(check.text).toBe("Abá es la fuente del amor [1].");
	expect(check.defects).toEqual([]);
	expect(checkAnswer("Abba es el Padre [1].", 1, "es").defects).toContain("term_spelling");
	expect(dropEditorial(note)).toBe("");
	expect(answerEvidenceText("Tesis: Abá es la fuente.\nPendiente de verificar: cotejar Aba.")).toBe(
		"Tesis: Abá es la fuente.",
	);
	expect(
		answerEvidenceText("Uso devocional y familiar de Aba. Pendiente de verificar. Jastrow apoyo léxico."),
	).toBe("Uso devocional y familiar de Aba. Jastrow apoyo léxico.");
	const teaching =
		"Las categorías se conservan como esquema pedagógico de la clase. El uso real de cada término es más amplio y debe verificarse pasaje por pasaje. Elohim es amor manifiesto.";
	expect(isEditorial(teaching)).toBe(false);
	expect(answerEvidenceText(teaching)).toBe(teaching);
});

test("Ask cleans evidence labels and broken markers while preserving citation numbers", () => {
	for (const [draft, expected] of [
		["el CARD indica que Nicodemo percibe la necesidad de nacer de arriba [1].", "la nota indica que Nicodemo percibe la necesidad de nacer de arriba [1]."],
		["Se traduce como “memorial” y “convocación” según la tesis del CARD [2].", "Se traduce como “memorial” y “convocación” según la tesis de la nota [2]."],
		["La respuesta [1]. [ ]", "La respuesta [1]."],
		["El texto [y] \u200b[2].", "El texto [2]."],
		["El texto (‑‑ [1], [2]).", "El texto ([1], [2])."],
		["El texto (‑‑‑).", "El texto."],
		["Ver [#santiago_2_17] y #devarim_5_14-15 [2].", "Ver santiago 2:17 y devarim 5:14-15 [2]."],
		["Ver #shemot\u202f20 y #devarim\u00a05 [1].", "Ver shemot 20 y devarim 5 [1]."],
		["Ver (ver CARD [1] y A [2]) y (CARD [1]).", "Ver (ver [1] y [2]) y [1]."],
		["A veces (A [2]) T [1] V [2].", "A veces [2] [1] [2]."],
	] as const) {
		expect(checkAnswer(draft, 2, "es").text).toBe(expected);
	}
});

test("Ask and MCP check lexical claims, comparisons and sentence boundaries against citations", () => {
	for (const prompt of [answerSystem("definition", "es"), answerSystem("general", "es"), COMMENTARY_INSTRUCTIONS]) {
		expect(prompt).toContain("Keep each root with its own gloss");
		expect(prompt).toContain("Preserve approximate meanings");
		expect(prompt).toContain("Compare parallel table rows");
		expect(prompt).toContain("Never splice a command into indirect speech");
	}
});

test("keeps parallel source rows separate in the model evidence", () => {
	expect(answerEvidenceText("| #a_1 | first | | #b_2 | second |")).toBe("| #a_1 | first |\n| #b_2 | second |");
});
