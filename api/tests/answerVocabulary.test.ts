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
