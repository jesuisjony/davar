import { fixture, interlinearFixtures } from "./interlinearFixtures";
import { buildWordEntry } from "./wordEntry";

const hebrew = {
	strong_number: "H7225",
	hebrew: "רֵאשִׁית",
	occurrences_count: 1,
	gloss: { en: "beginning" },
	definitions: [],
};

export const normalWordFixtures = [
	...interlinearFixtures
		.filter(
			({ entry, language }) =>
				language === "es" &&
				["H430", "H1732", "H8310", "G3056", "G1510", "G6063"].includes(
					entry.strong,
				),
		)
		.map((item) =>
			item.entry.strong === "H430"
				? {
						...item,
						expected: [...item.expected, "Magistrado"],
						excluded: [],
					}
				: item,
		),
	fixture({
		strong: "H7225",
		lemma: "רֵאשִׁית",
		transliteration: "bereshit",
		morph: "HR/Ncfsa",
		gloss: "principio",
		definitions: ["jefe", "primero"],
		expected: ["Principio", "Jefe", "Primero"],
	}),
	fixture({
		strong: "H8064",
		lemma: "שָׁמַיִם",
		transliteration: "shamayim",
		morph: "HNcmpa",
		gloss: "cielo",
		definitions: ["Frases"],
		expected: ["Cielo"],
		excluded: ["Frases"],
	}),
	fixture({
		strong: "G3588",
		lemma: "ὁ",
		transliteration: "ho",
		morph: "T-NSM",
		gloss: "el",
		expected: ["El"],
		excluded: ["Piloto o timonero"],
	}),
	fixture({
		strong: "H1697",
		lemma: "דָּבָר",
		transliteration: "davar",
		morph: "HNcmsa",
		gloss: "palabra",
		expected: ["Palabra"],
		excluded: ["Deuteronomio"],
	}),
	{
		asset: hebrew,
		language: "he" as const,
		entry: buildWordEntry({ asset: hebrew, language: "he", morph: "HR/Ncfsa" }),
		expected: ["Beginning"],
		excluded: [],
	},
].map((item) => ({ ...item, excluded: item.excluded ?? [] }));
