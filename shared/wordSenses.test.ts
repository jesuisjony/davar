import { expect, test } from "bun:test";
import {
	dictionaryGloss,
	isLongDefinition,
	isMatchingSense,
	orderedSenses,
	prefixMeanings,
} from "./wordSenses";

test("puts the contextual sense first and preserves the remaining dictionary order", () => {
	expect(
		orderedSenses(
			["origin", "Word, speech", "reason", "word, speech."],
			"speech",
		),
	).toEqual(["Word, speech", "origin", "reason"]);
	expect(isMatchingSense("sword", "word")).toBe(false);
});

test("merges typography variants while keeping distinct accented senses", () => {
	expect(orderedSenses(["l’été", "L'été.", "el", "él", " "])).toEqual([
		"l’été",
		"el",
		"él",
	]);
	expect(isMatchingSense("el", null)).toBe(false);
});

test("separates study paragraphs from brief senses", () => {
	expect(isLongDefinition("the heavens")).toBe(false);
	expect(isLongDefinition("Study text. ".repeat(10))).toBe(true);
});

test("recognizes reordered synonyms and supplied articles in the verse", () => {
	expect(
		orderedSenses(
			["chief", "Beginning, origin", "Origin, the beginning"],
			"In the beginning",
		),
	).toEqual(["Beginning, origin", "chief"]);
	expect(isMatchingSense("commencement", "Au commencement")).toBe(true);
	expect(isMatchingSense("principio", "En el principio")).toBe(true);
});

test("prefixes use localized senses when the dictionary only has English", () => {
	const entry = { en: ["in"], es: ["en"] };
	expect(prefixMeanings("Hb", "fr", entry)).toContain("dans");
	expect(prefixMeanings("Hb", "he", entry)).toContain("בתוך");
	expect(prefixMeanings("Hb", "es", entry)).toEqual(["en"]);
});

test("keeps the fullest synonym group without merging partial overlaps", () => {
	expect(
		orderedSenses(
			[
				"Beginning",
				"Beginning, Origin",
				"Origin, the beginning",
				"Origin, source",
			],
			"In the beginning",
		),
	).toEqual(["Beginning, Origin", "Origin, source"]);
	expect(orderedSenses(["El principio, origen", "Principio"])).toEqual([
		"El principio, origen",
	]);
});

test("dictionary headings keep the concise leading sense", () => {
	expect(dictionaryGloss(["Word, speech", "Say", "Word"])).toBe("Word");
	expect(dictionaryGloss(["Beginning, origin", "Origin"])).toBe(
		"Beginning, origin",
	);
	expect(dictionaryGloss(["Study text. ".repeat(10)])).toBeUndefined();
});
