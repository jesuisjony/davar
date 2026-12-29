import { instanceSurface } from "./instanceSurface";
import type { LexiconDefinitionAsset, LexiconEntryAsset } from "./lexiconAssets";
import { buildWordEntry, type LocalizedText, type WordEntry } from "./wordEntry";

type Language = LocalizedText["language"];

export type GreekLexiconEntry = {
	derivation?: string;
	gloss?: LexiconEntryAsset["gloss"];
	strong?: string;
	lemma?: string;
	translit_en?: string;
	translit_es?: string;
	translit_he?: string;
	definitions?: Partial<Record<Language, Pick<LexiconDefinitionAsset, "source" | "review_status" | "license"> & {
		short?: string | null;
		fuller?: string | null;
	}>>;
	occurrences_count?: number;
	instances?: {
		book: string;
		chapter: number;
		verse?: number | null;
		verse_id?: string;
		index: number;
		text?: string;
	}[];
};

export function greekWordAsset(
	entry: GreekLexiconEntry,
	strong: string,
	custom?: Partial<LexiconEntryAsset> | null,
): LexiconEntryAsset {
	const definitions = [...(custom?.definitions ?? [])];
	for (const [language, row] of Object.entries(entry.definitions ?? {})) {
		if (row.review_status === "blocked") continue;
		for (const kind of ["short", "fuller"] as const) {
			const text = row[kind];
			if (!text || (kind === "fuller" && text === row.short)) continue;
			definitions.push({
				[`text_${language}`]: text,
				source: row.source ?? "stepbible-tbesg",
				review_status: row.review_status,
				license: row.license,
				definition_kind: kind,
			});
		}
	}
	return {
		strong_number: entry.strong ?? strong,
		hebrew: entry.lemma,
		translit_en: entry.translit_en,
		translit_es: entry.translit_es,
		derivation: entry.derivation ?? custom?.derivation,
		gloss: { ...custom?.gloss, ...entry.gloss },
		definitions,
		occurrences_count: entry.occurrences_count ?? 0,
	};
}

function glossRows(entry: WordEntry) {
	return entry.primaryGloss ? [entry.primaryGloss] : [];
}

function meaningFields(wordEntry: WordEntry, language: Language) {
	const gloss = glossRows(wordEntry);
	const senses = wordEntry.senses.map(({ source, gloss: text }) => ({
		source, text, language: wordEntry.fallbackFrom ?? language,
	}));
	const details = (kind: "fuller" | "study") => {
		const rows = wordEntry.detail
			.filter(block => (block.kind ?? "study") === kind)
			.map(({ source, paragraphs }) => ({
				source, text: paragraphs.join("\n\n"), language,
				license: wordEntry.sources.find(item => item.source === source)?.license,
			}));
		return rows.length ? rows : undefined;
	};
	return {
		wordEntry,
		derivation: wordEntry.derivation?.text,
		definitions: gloss,
		gloss,
		senses: senses.length ? senses : undefined,
		fuller_definitions: details("fuller"),
		study_definitions: details("study"),
	};
}

export function wordEntryResponse(asset: LexiconEntryAsset, language: Language) {
	const wordEntry = buildWordEntry({ asset, language });
	const root = asset.root_definitions?.length ? buildWordEntry({
		asset: {
			strong_number: asset.root_strong ?? asset.strong_number,
			hebrew: asset.root,
			definitions: asset.root_definitions,
			occurrences_count: 0,
		},
		language,
	}) : undefined;
	return {
		...asset,
		...meaningFields(wordEntry, language),
		hebrew: wordEntry.lemma || asset.hebrew,
		root_definitions: root && glossRows(root),
	};
}

export function greekWordEntryResponse(
	entry: GreekLexiconEntry,
	strong: string,
	language: Language,
	custom?: Partial<LexiconEntryAsset> | null,
) {
	const asset = greekWordAsset(entry, strong, custom);
	const wordEntry = buildWordEntry({
		asset, language, transliteration: language === "he" ? entry.translit_he : undefined,
	});
	const fields = meaningFields(wordEntry, language);
	const surface = instanceSurface({
		instance_total: entry.occurrences_count,
		instances: entry.instances?.map(row => ({
			...row, verse: row.verse ?? undefined,
		})),
	});
	return {
		...fields,
		strong_number: asset.strong_number,
		source_language: "greek" as const,
		greek: wordEntry.lemma,
		lemma: wordEntry.lemma,
		lemma_translit_en: entry.translit_en,
		lemma_translit_es: entry.translit_es,
		lemma_translit_he: entry.translit_he,
		translit_en: entry.translit_en,
		translit_es: entry.translit_es,
		translit_he: entry.translit_he,
		full_definition: fields.fuller_definitions?.[0]?.text,
		short_meaning: wordEntry.primaryGloss?.text,
		occurrences_count: surface.total,
		instances: surface.instances,
	};
}
