import { expect, test } from "bun:test";
import { normalizeVocabulary } from "../src/services/answerVocabulary";
import { checkAnswer } from "../src/services/commentaryAnswer";

test("book aliases use note prose outside quotations", () => {
	expect(normalizeVocabulary("La tarjeta indica «la tarjeta dice»", "")).toBe("La nota indica «la tarjeta dice»");
	expect(normalizeVocabulary("Romans, Romaim, Marcos, Mattityahu, Isaías, 1 John, Yojanan Alef. «Markos»", ""))
		.toBe("Romanos, Romanos, Marcos, Mateo, Yeshayahu, 1 Juan, 1 Juan. «Markos»");
});

test("citations keep their numbers across Unicode label spacing", () => {
	expect(checkAnswer("La nota indica [[1]]. Otra (A [2]). Sigue (V [3]). Fin (T [4]).", 4, "es").text)
		.toBe("La nota indica [1]. Otra [2]. Sigue [3]. Fin [4].");
});

test("a restarted answer discards the partial model turn", () => {
	expect(checkAnswer("Fragment<|end|><|start|>assistant<|channel|>final<|message|>Final [V 15:34][1].", 1, "es").text)
		.toBe("Final [1].");
});

test("normalizes spaced source markers and removes empty citation brackets", () => {
	expect(checkAnswer("Uno [V 1]. Dos [A 2]. Tres [T 3]. Fin [CARD 4]. 【】", 4, "es").text)
		.toBe("Uno [1]. Dos [2]. Tres [3]. Fin [4].");
});

test("keeps corpus book spellings and distinguishes evidence cards from epistles", () => {
	expect(normalizeVocabulary("Vaikra, Jueces, Jonás, Nahúm, Joel", "")).toBe("Vaikra, Shoftim, Yonah, Najum, Yoel");
	expect(normalizeVocabulary("La tarjeta [1]", "")).toBe("La nota [1]");
	expect(normalizeVocabulary("La carta indica «la carta indica» en la carta a Romanos.", ""))
		.toBe("La nota indica «la carta indica» en la carta a Romanos.");
});

test("renders anchored and spaced references and parenthesized evidence", () => {
	const draft = checkAnswer("Ver [#santiago_2_17]【2】 y Vayikrá 23 24 (A 1).", 2, "es");
	expect(normalizeVocabulary(draft.text, "")).toBe("Ver Yaakov 2:17 [2] y Vayikrá 23:24 [1].");
	expect(normalizeVocabulary("“devarim 8:2 explica; devarim 8:18 confirma”", ""))
		.toBe("“Devarim 8:2 explica; Devarim 8:18 confirma”");
});

test("removes internal labels in evidence attributions", () => {
	expect(normalizeVocabulary("Según la tarjeta, el comentario de PARASHOT 2023 señala", ""))
		.toBe("Según la nota, el comentario señala");
});

test("turns evidence-number anchor markers into plain citations", () => {
	const draft = "Yom Teruá es reposo [8‑#vayikra_23_24]; Bamidbar lo repite [8-#bamidbar_29_1]. El shofar en el jubileo [8‑#vayikra_25_9].";
	expect(checkAnswer(draft, 9, "es").text)
		.toBe("Yom Teruá es reposo [8]; Bamidbar lo repite [8]. El shofar en el jubileo [8].");
	expect(checkAnswer("Viviera [3‑#bamidbar_21_6,8‑9] y [3‑#juan_3_14‑15] [2‑#1_juan_2_3].", 4, "es").text)
		.toBe("Viviera [3] y [3] [2].");
	for (const kept of ["Ver [3‑4] y [5‑6] y [1‑9].", "Dice [Vayikrá 23:24] y [V‑Mateo 5:17].", "Texto [nota](https://example.org/a) y [8]."]) {
		expect(checkAnswer(kept, 9, "es").text).toBe(kept);
	}
});
