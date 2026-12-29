import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { structureDefinitionMeanings } from "@davar/shared/definitionMeanings";
import { greekStrongFamily } from "@davar/shared/greekBesorah";
import type { LexiconEntryAsset } from "@davar/shared/lexiconAssets";
import { buildWordEntry } from "@davar/shared/wordEntry";
import {
	visibleDetail,
	visibleSenses,
	wordEntryPreview,
} from "@davar/shared/wordEntryPreview";
import {
	type GreekLexiconEntry,
	greekWordAsset,
	wordEntryResponse,
} from "@davar/shared/wordEntryResponse";
import { isLongDefinition, orderedSenses } from "@davar/shared/wordSenses";

const data = join(import.meta.dir, "../public/data");
function readShards<T>(path: string) {
	const entries: Record<string, T> = {};
	for (const file of readdirSync(path)) {
		if (file.endsWith(".json"))
			Object.assign(
				entries,
				JSON.parse(readFileSync(join(path, file), "utf8")),
			);
	}
	return entries;
}

const dictionary = readShards<LexiconEntryAsset>(join(data, "dict/entries"));
const { revision } = JSON.parse(
	readFileSync(join(data, "greek/manifest.json"), "utf8"),
);
const greek = readShards<GreekLexiconEntry>(
	join(data, "greek/releases/sblgnt", revision, "lexicon"),
);
for (const [strong, row] of Object.entries(greek)) {
	dictionary[strong] = greekWordAsset(
		row,
		strong,
		dictionary[greekStrongFamily(strong)] ?? dictionary[strong],
	);
}

const languages = ["es", "en", "fr", "he"] as const;
const words = [
	"H1732",
	"H8310",
	"H7462",
	"H1254",
	"H430",
	"H8064",
	"H3068",
	"H853",
	"H1697",
	"H4430",
	"H2324",
	"H2493",
	"G3056",
	"G1510",
	"G3588",
	"G3004G",
	"G6063",
	"G5008",
	"H7225",
];

for (const language of languages) {
	test(`word cards in ${language} preserve localized glosses and distinct short senses`, () => {
		for (const strong of words) {
			const asset = dictionary[strong];
			const entry = buildWordEntry({ asset, language });
			expect(entry.strong).toBe(strong);
			expect(entry.primaryGloss?.text).toBeTruthy();
			const gloss = language === "he" ? undefined : asset.gloss?.[language];
			if (gloss) expect(entry.primaryGloss?.text).toBe(gloss);
			const labels = entry.senses.map(({ gloss }) =>
				gloss.toLowerCase().normalize("NFD").replace(/\p{M}/gu, ""),
			);
			expect(new Set(labels).size).toBe(labels.length);
			expect(labels.every((label) => label.length <= 60)).toBe(true);
			if (["H4430", "H2324", "H2493"].includes(strong)) {
				expect(entry.sourceLanguage).toBe("aramaic");
				expect(labels.length).toBeGreaterThan(0);
			}
			if (strong === "G6063" && language === "fr") {
				expect(labels.length).toBeGreaterThan(0);
				expect(labels.join(" ")).not.toMatch(/to know/);
			}
			if (strong === "H7225" && language === "he") {
				expect(entry.primaryGloss?.language).toBe("he");
				const fallback = buildWordEntry({
					language,
					asset: { ...asset, definitions: [] },
				});
				expect(fallback.fallbackFrom).toBe("en");
				expect(fallback.primaryGloss?.text).toBe("beginning");
			}
		}
	});

	test(`blocked rows cannot reach the ${language} card or root`, () => {
		const blocked = {
			review_status: "blocked" as const,
			source: "private-source",
			text_es: "forbidden",
			text_en: "forbidden",
			text_fr: "forbidden",
			text_he: "forbidden",
		};
		const asset = {
			...dictionary.D3691389,
			definitions: [blocked],
			root_definitions: [blocked],
		};
		const response = wordEntryResponse(asset, language);
		expect(response.wordEntry.primaryGloss).toBeNull();
		expect(response.wordEntry.senses).toEqual([]);
		expect(JSON.stringify(response)).not.toMatch(/forbidden|private-source/);
		const greekAsset = greekWordAsset(
			{
				definitions: {
					[language]: {
						...blocked,
						short: "forbidden",
						fuller: "forbidden detail",
					},
				},
			},
			"G3056",
			asset,
		);
		expect(
			JSON.stringify(buildWordEntry({ asset: greekAsset, language })),
		).not.toMatch(/forbidden|private-source/);
	});
}

const spanish = (strong: string, contextual?: string) =>
	buildWordEntry({ asset: dictionary[strong], language: "es", contextual });
const senses = (strong: string) =>
	spanish(strong).senses.map((s) => s.gloss.toLowerCase());
const detail = (strong: string) =>
	spanish(strong)
		.detail.flatMap((b) => b.paragraphs)
		.join("\n");

test("Spanish names, grammar, usage notes and the dictionary form stay distinct", () => {
	expect(spanish("H1732").primaryGloss?.text).toBe("David");
	expect(senses("H1732").join(" ")).not.toMatch(/olla|jarra|caldera|cesta/);
	expect(spanish("H8310").primaryGloss?.text).toBe("Sarsequim");
	expect(senses("H7462")).toContain("pastorear, cuidar, pacer");
	expect(senses("H7462").join(" ")).not.toMatch(/trans\.|niph\.|hiph\.|sq\./);
	expect(senses("H430")).toContain("dios");
	expect(senses("H8064").join(" ")).not.toMatch(/frases|elías fue llevado/);
	expect(detail("H8064")).toMatch(/Elías fue llevado/i);
	expect(senses("H3068").join(" ")).not.toMatch(/se usa con|Ex 3:12/i);
	expect(detail("H3068")).toContain("se usa con");
	expect(spanish("H853").senses).toContainEqual(
		expect.objectContaining({
			kind: "grammatical",
			gloss: expect.stringMatching(/marca del acusativo/i),
		}),
	);
	expect(senses("H1697").join(" ")).not.toContain("deuteronomio");
	expect(spanish("H1697").lemma.replace(/\p{M}/gu, "")).toBe("דבר");
});

test("context matches a dictionary sense without changing its order", () => {
	const entry = spanish("H1254", "creó");
	const create = entry.senses.find((s) => s.gloss.toLowerCase() === "crear");
	expect(create).toBeDefined();
	expect(entry.contextual?.matchedSenseId).toBe(create?.id);
	expect(entry.senses).toEqual(spanish("H1254").senses);
});

test("Spanish Greek cards keep the lexical reading", () => {
	expect(senses("G3056")).toContain("palabra");
	const text = detail("G3056");
	expect(text.length).toBeGreaterThan(0);
	expect(visibleDetail(text, false).length).toBeLessThanOrEqual(600);
	expect(visibleDetail(text, true)).toBe(text);
	expect(senses("G1510").join(" ")).not.toContain("to be");
	expect(senses("G3588").join(" ")).not.toContain("piloto o timonero");
	expect(spanish("G3004G").primaryGloss?.text).toBe("decir");
	expect(senses("G6063")).toEqual(expect.arrayContaining(["saber", "conocer"]));
	expect(senses("G5008")).toContain("niña");
});

test("an entry containing only blocked definitions has no invented sense", () => {
	const asset = dictionary.D3691389;
	expect(asset.definitions.length).toBeGreaterThan(0);
	expect(
		asset.definitions.every((row) => row.review_status === "blocked"),
	).toBe(true);
	for (const language of languages) {
		const entry = buildWordEntry({ asset, language });
		expect(entry.primaryGloss).toBeNull();
		expect(entry.senses).toEqual([]);
		expect(entry.detail).toEqual([]);
	}
});

function previousSpanishCard(asset: LexiconEntryAsset) {
	const rows = asset.definitions.flatMap((row) =>
		row.text_es
			? [
					{
						...row,
						text: row.text_es,
						role:
							row.definition_kind === "fuller"
								? ("fuller" as const)
								: undefined,
					},
				]
			: [],
	);
	const previous = structureDefinitionMeanings(rows);
	const senses = orderedSenses(
		[...previous.gloss, ...previous.senses].map((row) => row.text),
	).filter((text) => !isLongDefinition(text));
	const blocked = [...previous.primary, ...previous.secondary].filter(
		(row) => row.review_status === "blocked",
	).length;
	return { senses, blocked };
}

test("occurring entries exclude blocked rows and cap the initial display", () => {
	const before = { blockedRows: 0, emptySpanishHebrew: 0, overEight: 0 };
	const after = { ...before };
	let hebrew = 0;
	let occurring = 0;
	for (const asset of Object.values(dictionary)) {
		if (!asset.occurrences_count) continue;
		occurring++;
		const previous = previousSpanishCard(asset);
		before.blockedRows += previous.blocked;
		if (previous.senses.length > 8) before.overEight++;
		const definitions = asset.definitions.filter(
			(row) => row.review_status !== "blocked",
		);
		const entry = buildWordEntry({ asset, language: "es" });
		if (asset.strong_number.startsWith("H")) {
			hebrew++;
			if (!previous.senses.length) before.emptySpanishHebrew++;
			if (!entry.primaryGloss && !entry.senses.length)
				after.emptySpanishHebrew++;
		}
		if (visibleSenses(entry.senses, false).length > 8) after.overEight++;
		if (entry.senses.length > 8)
			expect(visibleSenses(entry.senses, true)).toEqual(entry.senses);
		if (definitions.length === asset.definitions.length) continue;
		for (const language of languages) {
			const actual =
				language === "es" ? entry : buildWordEntry({ asset, language });
			const clean = buildWordEntry({
				asset: { ...asset, definitions },
				language,
			});
			if (!Bun.deepEquals(actual, clean)) {
				after.blockedRows += asset.definitions.length - definitions.length;
				break;
			}
		}
	}
	console.log("Spanish card corpus", { occurring, hebrew, before, after });
	expect(hebrew).toBeGreaterThan(0);
	expect(occurring).toBeGreaterThan(hebrew);
	expect(before.blockedRows).toBeGreaterThan(0);
	expect(after.blockedRows).toBe(0);
	expect(after.emptySpanishHebrew / hebrew).toBeLessThan(0.01);
	expect(after.overEight).toBe(0);
}, 30000);

test("long published glosses stay in their own language while senses remain short", () => {
	for (const strong of ["G1327", "H2992"]) {
		const asset = dictionary[strong];
		const entry = buildWordEntry({ asset, language: "fr" });
		expect(entry.primaryGloss?.text).toBe(asset.gloss?.fr);
		expect(entry.fallbackFrom).toBeUndefined();
		expect(entry.senses.every(({ gloss }) => gloss.length <= 60)).toBe(true);
	}
});

test("fallback prefers an available gloss, English for Hebrew, then a proper name", () => {
	const asset = {
		strong_number: "H1",
		occurrences_count: 1,
		gloss: { es: "padre" },
		definitions: [{ text_en: "father" }],
	};
	const french = buildWordEntry({ asset, language: "fr" });
	expect(french.fallbackFrom).toBe("es");
	expect(french.primaryGloss?.text).toBe("padre");
	const hebrew = buildWordEntry({ asset, language: "he" });
	expect(hebrew.fallbackFrom).toBe("en");
	expect(hebrew.primaryGloss?.text).toBe("father");
	const name = buildWordEntry({
		asset: { ...asset, definitions: [], gloss: {} },
		language: "es",
		morph: "HNp",
		transliteration: "David",
	});
	expect(name.primaryGloss?.text).toBe("Nombre propio · David");
	expect(name.fallbackFrom).toBeUndefined();
});

test("localized morphology separates prefixes and omits unknown codes", () => {
	for (const [morph, label] of [
		["HVqp3ms", "Verbo, qal, perfecto, 3ª persona masculino singular"],
		[
			"HC/Vpw3mp",
			"Conjunción · Verbo, piel, imperfecto consecutivo, 3ª persona masculino plural",
		],
		["HR/Ncfsa", "Preposición · Sustantivo, femenino, singular, absoluto"],
		["ANcmsd/Td", "Sustantivo, masculino, singular, determinado · Artículo"],
		["N-DSF", "Sustantivo, dativo, singular, femenino"],
		["V-IAI-3S", "Verbo, imperfecto, activo, indicativo, 3ª persona, singular"],
		["T-NSM", "Artículo, nominativo, singular, masculino"],
		["unknown", undefined],
	] as const) {
		const asset = dictionary[morph.includes("-") ? "G3056" : "H1254"];
		const entry = buildWordEntry({ asset, language: "es", morph });
		expect(entry.morph?.label).toBe(label);
	}
});

test("contextual matches handle participles and names", () => {
	for (const [strong, contextual, expected] of [
		["H1254", "creado", "Crear"],
		["H1732", "de David", "David"],
	]) {
		const entry = spanish(strong, contextual);
		expect(
			entry.senses
				.find((s) => s.id === entry.contextual?.matchedSenseId)
				?.gloss.split(";")[0],
		).toBe(expected);
	}
});

test("interlinear previews retain dictionary order across languages", () => {
	for (const [language, strong] of [
		["fr", "H8306"],
		["en", "H7225"],
		["es", "H7225"],
	] as const) {
		const entry = buildWordEntry({ asset: dictionary[strong], language });
		const preview = wordEntryPreview(
			entry,
			{ language },
			[],
			true,
			"interlinear",
		);
		expect(entry.fallbackFrom).toBeUndefined();
		expect(preview.senses.length).toBeGreaterThan(1);
		expect(preview.senses).toEqual(entry.senses.map((s) => s.gloss));
		if (language === "es")
			expect(preview.senses).toEqual(
				expect.arrayContaining(["Principio", "Primero", "Jefe"]),
			);
	}
});

test("normal cards show the BDB senses before supplementary material", () => {
	const preview = wordEntryPreview(
		spanish("H7225"),
		{ language: "es", contextual: "En el principio" },
		[],
		false,
	);
	expect(preview.gloss).toBe("Principio");
	expect(preview.senses.slice(0, 2)).toEqual(["Jefe", "Primero"]);
	expect(preview.senses).not.toContain("Principio");
	expect(preview.senses).toHaveLength(8);
	expect(preview.matched).toBe(-1);
});

test("normal cards show each term of a split Greek gloss once", () => {
	const preview = wordEntryPreview(
		spanish("G1510"),
		{ language: "es" },
		[],
		false,
	);
	expect([preview.gloss, ...preview.senses]).toEqual(["Ser", "Estar"]);
});
