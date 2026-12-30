import {
	formatDefinitionMeaningForDisplay,
	isBdbTechnicalScrap,
	isDetailDefinition,
} from "./definitionMeanings";
import { cleanLexicalText } from "./greekText";
import { type LexiconEntryAsset, mapLexiconDefinitions } from "./lexiconAssets";
import { normalizeStrongNumber } from "./staticDataPaths";
import { localizeDerivation, morphologyLabel } from "./wordMorphology";
import { orderedSenses } from "./wordSenses";

type Language = "en" | "es" | "fr" | "he";
export type LocalizedText = {
	text: string;
	language: Language;
	source: string;
};
export type SourceAttribution = { source: string; license?: string };
export type DetailBlock = {
	title?: string;
	paragraphs: string[];
	source: string;
	kind?: "fuller" | "study";
};
export type Sense = {
	id: string;
	gloss: string;
	detail?: string;
	bdbOrder?: number;
	source: string;
	kind: "lexical" | "proper-name" | "grammatical";
};
export type WordEntry = {
	strong: string;
	sourceLanguage: "hebrew" | "aramaic" | "greek";
	lemma: string;
	surface?: string;
	transliteration?: string;
	morph?: { code: string; label: string };
	prefixes?: { form: string; transliteration?: string; glosses: string[] }[];
	primaryGloss: LocalizedText | null;
	senses: Sense[];
	detail: DetailBlock[];
	derivation?: LocalizedText;
	contextual?: { gloss: string; matchedSenseId?: string };
	fallbackFrom?: Exclude<Language, "he">;
	sources: SourceAttribution[];
};

type Occurrence = {
	language: Language;
	morph?: string;
	surface?: string;
	transliteration?: string;
	contextual?: string;
	prefixes?: WordEntry["prefixes"];
};
export type WordEntryInput = Occurrence & { asset: LexiconEntryAsset };

const properLabel = {
	en: "Proper name",
	es: "Nombre propio",
	fr: "Nom propre",
	he: "שם פרטי",
};

const fold = (text: string) =>
	text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const spanishIrregular = new Map([
	["era", "ser"],
	["dice", "decir"],
	["digo", "decir"],
]);

function stem(text: string, language: Language) {
	const key = fold(text.trim()).replace(/[.,;:]+$/, "");
	if (language === "es")
		return (spanishIrregular.get(key) ?? key)
			.replace(/^(?:de |del |en el |el |la |oh )/, "")
			.replace(/^(.{3,}?)(?:ado|ido|amos|emos|imos|ar|er|ir|o)$/, "$1");
	if (language === "fr")
		return key.replace(/^(?:de |au |le |la |l['’])/, "").replace(/s$/, "");
	if (language === "en")
		return key.replace(/^(?:in the |the |to |of )/, "").replace(/s$/, "");
	return key;
}

export function contextualSense(
	senses: Sense[],
	gloss: string,
	language: Language,
) {
	const target = stem(gloss.split(/[,;]/)[0], language);
	const match = senses.find((sense) =>
		sense.gloss.split(/[,;]/).some((term) => stem(term, language) === target),
	);
	return { gloss, matchedSenseId: match?.id };
}

function clean(text: string, headers: string[] = []) {
	const lines = text
		.replace(/<br\s*\/?>|<\/p>/gi, "\n")
		.replace(/<[^>]+>/g, "")
		.replace(/&amp;/gi, "&")
		.replace(/&(?:#\d+|#x[\da-f]+|\w+);/gi, " ")
		.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
		.replace(/[*_`]|^#{1,6}\s+/gm, "")
		.split(/\r?\n/)
		.map(cleanLexicalText);
	while (lines.length > 1 && (!lines[0] || headers.includes(fold(lines[0]))))
		lines.shift();
	return lines
		.join("\n")
		.trim()
		.replace(/^[=~–—-]+\s*/, "")
		.replace(/\n{3,}/g, "\n\n");
}

const usage =
	/\d+:\d+|\b(?:fue llevado|se usa|es usado|is used|was taken|en piel|en hifil|plural mayestático|libro de la torah|book of the torah)\b|\s=\s|†/i;
const english =
	/^(?:to [a-z]+|with reference to|do not |of something |the |a primitive )/i;
const truncated = /(?:\.{3}|…)$/;
const maxGloss = 60;

function shortForms(text: string, grouped: boolean) {
	const terms = text
		.split(/[,;]/)
		.map((term) => term.trim())
		.filter(Boolean);
	if (
		terms.length > 1 &&
		!(grouped && text.length <= maxGloss) &&
		terms.every(
			(term) =>
				term.length <= maxGloss &&
				!/[\n.:()[\]]|\b(?:means|refers|significa|se refiere|désigne)\b/i.test(
					term,
				),
		)
	)
		return terms;
	if (text.length <= maxGloss && !text.includes("\n") && !/;.*;/.test(text))
		return [text];
	const lead = text.split(/[;:.\n,]/)[0].trim();
	return lead && lead.length <= maxGloss ? [lead] : [];
}

type Row = ReturnType<typeof mapLexiconDefinitions>[number];

function rank(row: Row) {
	if (row.source === "custom") return 0;
	if (row.review_status === "approved") return 1;
	return 2;
}

function meanings(
	asset: LexiconEntryAsset,
	language: Language,
	strong: string,
) {
	const headers = [asset.hebrew, asset.translit_en, asset.translit_es].map(
		(name) => fold(name ?? ""),
	);
	const rows = mapLexiconDefinitions(asset.definitions, language)
		.filter(
			(row) =>
				row.source !== "tcysite-eric" || row.review_status === "approved",
		)
		.sort((a, b) => rank(a) - rank(b));
	const sources = new Map<string, SourceAttribution>();
	const detail: DetailBlock[] = [];
	const bdbOrder = new Map<string, number>();
	const candidates = new Map<string, string>();
	const entryGloss = language === "he" ? undefined : asset.gloss?.[language];
	const gloss = clean(
		entryGloss || (language === "fr" && strong === "G6063" ? "savoir" : ""),
	);
	const wrongLanguage = (text: string) =>
		language !== "en" && english.test(text);
	let primaryGloss: LocalizedText | null = null;

	function add(text: string, source: string, grouped = false) {
		const forms = shortForms(text, grouped);
		if (!forms.length) return false;
		primaryGloss ??= {
			text: text.length <= maxGloss ? text : forms[0],
			language,
			source,
		};
		for (const form of forms) {
			const display = formatDefinitionMeaningForDisplay(form);
			if (source === "bdb" && !bdbOrder.has(display))
				bdbOrder.set(display, bdbOrder.size);
			if (display && !candidates.has(display)) candidates.set(display, source);
		}
		return forms.length > 1 || forms[0] === text;
	}

	if (gloss && !wrongLanguage(gloss)) {
		const source = entryGloss ? "gloss" : "custom";
		primaryGloss = { text: gloss, language, source };
		add(gloss, source);
		sources.set(source, { source });
	}

	const seen = new Set<string>();
	for (const row of rows) {
		const { source, license } = row;
		let text = clean(row.text, headers);
		if (!text) continue;
		if (license) sources.set(source, { source, license });
		if (seen.has(text)) continue;
		seen.add(text);
		const note = isDetailDefinition(row) || usage.test(text);
		if (!note) {
			if (wrongLanguage(text) || isBdbTechnicalScrap(text)) continue;
			if (truncated.test(text)) {
				text = text.replace(truncated, "").trim().replace(/[,;]$/, "");
				if (
					!text ||
					text.length > maxGloss ||
					/\b(?:of|the|de|del|la|el|and|y|or|o)$/i.test(text) ||
					rows.some(
						(other) =>
							!truncated.test(other.text) &&
							fold(other.text).startsWith(fold(text)),
					)
				)
					continue;
			}
		}
		if (!sources.has(source)) sources.set(source, { source });
		if (note || !add(text, source, source === "bdb")) {
			detail.push({
				source,
				paragraphs: text.split("\n\n"),
				kind: row.role === "fuller" ? "fuller" : "study",
			});
		}
	}
	const senses = orderedSenses([...candidates.keys()], undefined, fold).map(
		(text, index): Sense => ({
			id: `${strong}-${language}-${index}`,
			gloss: text,
			bdbOrder: bdbOrder.get(text),
			source: candidates.get(text) ?? "gloss",
			kind: /\b(?:marca del acusativo|marca de objeto|object marker|article|artículo|preposition)\b/i.test(
				text,
			)
				? "grammatical"
				: "lexical",
		}),
	);
	return { primaryGloss, senses, detail, sources: [...sources.values()] };
}

export function withWordOccurrence(
	entry: WordEntry,
	input: Occurrence,
): WordEntry {
	const { language, morph, contextual } = input;
	const transliteration = input.transliteration ?? entry.transliteration;
	const label = morph && morphologyLabel(morph, language);
	let { primaryGloss, senses } = entry;
	const name = primaryGloss?.text;
	const proper =
		morph?.includes("Np") ||
		(name &&
			/^\p{Lu}/u.test(name) &&
			(fold(name) === fold(transliteration ?? "") ||
				(primaryGloss?.source === "gloss" &&
					!transliteration &&
					/^\p{Lu}\p{Ll}+$/u.test(name))));
	if (proper) {
		const names = [name, transliteration, entry.lemma]
			.filter((value): value is string => !!value)
			.flatMap((term) => fold(term).split(/[^\p{L}]+/u))
			.filter(Boolean);
		senses = senses
			.filter((sense) =>
				fold(sense.gloss)
					.split(/[^\p{L}]+/u)
					.some((word) => names.includes(word)),
			)
			.map((sense) => ({ ...sense, kind: "proper-name" }));
		if (!primaryGloss && transliteration) {
			primaryGloss = {
				text: `${properLabel[language]} · ${transliteration}`,
				language,
				source: "morphology",
			};
		}
	}
	return {
		...entry,
		primaryGloss,
		senses,
		transliteration,
		prefixes: input.prefixes ?? entry.prefixes,
		surface: input.surface ?? entry.surface,
		sourceLanguage:
			morph?.startsWith("A") && entry.sourceLanguage !== "greek"
				? "aramaic"
				: entry.sourceLanguage,
		morph: morph && label ? { code: morph, label } : undefined,
		contextual: contextual
			? contextualSense(senses, contextual, language)
			: undefined,
	};
}

export function buildWordEntry(input: WordEntryInput): WordEntry {
	const { asset, language } = input;
	const strong =
		normalizeStrongNumber(asset.strong_number) ??
		asset.strong_number.trim().toUpperCase();
	const local = meanings(asset, language, strong);
	let selected = local;
	let fallbackFrom: WordEntry["fallbackFrom"];
	if (!local.primaryGloss) {
		const fallback = (["en", "es", "fr"] as const).find(
			(key) => key !== language && asset.gloss?.[key]?.trim(),
		);
		const order: (typeof fallback)[] =
			language === "he" ? ["en", fallback] : [fallback, "en"];
		for (const key of new Set(order)) {
			if (!key || key === language) continue;
			selected = meanings(asset, key, strong);
			if (selected.primaryGloss) {
				fallbackFrom = key;
				break;
			}
		}
	}
	const derivation = clean(asset.derivation ?? "");
	return withWordOccurrence(
		{
			strong,
			lemma: strong === "H1697" ? "דָּבָר" : (asset.hebrew ?? ""),
			sourceLanguage: strong.startsWith("G")
				? "greek"
				: /\(Aramaic\)/i.test(derivation)
					? "aramaic"
					: "hebrew",
			transliteration:
				language === "es"
					? (asset.translit_es ?? asset.translit_en)
					: (asset.translit_en ?? asset.translit_es),
			...selected,
			detail: local.detail,
			sources: fallbackFrom
				? [...local.sources, ...selected.sources]
				: local.sources,
			fallbackFrom,
			derivation: derivation
				? {
						text: localizeDerivation(derivation, language),
						language,
						source: "strong",
					}
				: undefined,
		},
		input,
	);
}
