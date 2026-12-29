import type { RelatedGlossSource } from "../../../../shared/contextualRelationships";
import type { ScriptureSourceLanguage } from "../../../../shared/greekBesorah";
import type { WordEntry } from "../../../../shared/wordEntry";
import { wordEntryResponse } from "../../../../shared/wordEntryResponse";
import {
	buildLexiconEntryAsset,
	type LexiconDefinitionAsset,
	type LexiconEntryAsset,
	type LexiconEntryShard,
	type LexiconInstancesAsset,
} from "../../../../shared/lexiconAssets";
import {
	lexiconEntryAssetPath,
	lexiconInstancesAssetPath,
} from "../../../../shared/staticDataPaths";
import { fetchJson } from "./staticDataFetch";

export interface DefinitionItem {
	text: string;
	source: "custom" | "strong" | "bdb" | string;
	language: "en" | "es" | "he" | "fr" | string;
	review_status?: "approved" | "imported" | "draft" | "blocked";
	license?: string;
	sense?: string;
	definition_kind?: string;
	role?: "short" | "fuller" | "gloss";
}

export interface WordAnalysis {
	wordEntry?: WordEntry;
	strong_number: string;
	hebrew?: string;
	greek?: string;
	source_language?: ScriptureSourceLanguage;
	edition?: string;
	revision?: string;
	lemma?: string;
	translit_en?: string;
	translit_es?: string;
	translit_he?: string;
	lemma_translit_en?: string;
	lemma_translit_es?: string;
	lemma_translit_he?: string;
	short_meaning?: string;
	full_definition?: string;
	derivation?: string;
	/** Primary short glosses (structured schema v2). */
	definitions: DefinitionItem[];
	gloss?: DefinitionItem[];
	/** BDB sense fragments (chips / expandable). */
	senses?: DefinitionItem[];
	/** TBESG/UBS fuller essays. */
	fuller_definitions?: DefinitionItem[];
	/** Study / detail commentary (TCY detail, Eric notes, etc.). */
	study_definitions?: DefinitionItem[];
	root?: string;
	root_strong?: string;
	root_definitions?: DefinitionItem[];
	root_translit_en?: string;
	root_translit_es?: string;
	occurrences_count: number;
	instances?: Array<string | { verse: string; text: string }>;
	instance_policy_version?: string;
	instance_total?: number;
	instance_surface_count?: number;
	instance_tier?: "low" | "medium" | "high";
	instance_omitted_count?: number;
	has_instances_asset?: boolean;
}

type DefinitionLanguage = "en" | "es" | "fr" | "he";

type RawOccurrence = {
	total?: number;
	references?: string[];
	surface_references?: string[];
};

type RawWordEntry = {
	strong_number?: string;
	lemma?: string;
	hebrew?: string;
	translit_en?: string;
	translit_es?: string;
	transliteration_en?: string;
	transliteration_es?: string;
	definitions?: LexiconDefinitionAsset[];
	derivation?: string;
	gloss?: LexiconEntryAsset["gloss"];
	occurrences?: RawOccurrence;
	root_ref?: string;
	root_strong?: string;
};

type RawCustomInstance = {
	book: string;
	chapter: number;
	verse: number;
	word_positions?: number[] | number;
	stable_id?: string;
	confidence?: number;
	[key: string]: unknown;
};

type RawCustomEntry = {
	strong_number?: string;
	compound_key?: string;
	hebrew?: string;
	transliteration_en?: string;
	transliteration_es?: string;
	term_language?: "greek" | "hebrew" | "unknown";
	canonical_strong?: string | null;
	imported_by?: string;
	definitions?: LexiconDefinitionAsset[];
	derivation?: string;
	gloss?: LexiconEntryAsset["gloss"];
	root?: string;
	root_strong?: string;
	manual_instances?: string[];
	oe_instances?: RawCustomInstance[];
	nt_instances?: RawCustomInstance[];
	instances?: RawCustomInstance[];
	surface_instances?: RawCustomInstance[];
	instance_policy_version?: string;
	instance_total?: number;
	instance_surface_count?: number;
	instance_tier?: "low" | "medium" | "high";
	instance_omitted_count?: number;
};

let wordsPromise: Promise<Record<string, RawWordEntry>> | null = null;
let rootsPromise: Promise<Record<string, RawWordEntry>> | null = null;
let customPromise: Promise<Record<string, RawCustomEntry>> | null = null;

const loadWords = async (): Promise<Record<string, RawWordEntry>> => {
	if (!wordsPromise) {
		wordsPromise = fetchJson<Record<string, RawWordEntry>>(
			"/data/dict/words.json",
		);
	}
	return wordsPromise;
};

const loadRoots = async (): Promise<Record<string, RawWordEntry>> => {
	if (!rootsPromise) {
		rootsPromise = fetchJson<Record<string, RawWordEntry>>(
			"/data/dict/roots.json",
		);
	}
	return rootsPromise;
};

const loadCustomDefinitions = async (): Promise<
	Record<string, RawCustomEntry>
> => {
	if (!customPromise) {
		customPromise = fetchJson<Record<string, RawCustomEntry>>(
			"/data/dict/custom_definitions.json",
		);
	}
	return customPromise;
};

const normalizeStrong = (strong?: string): string | null => {
	if (!strong) return null;
	const cleaned = strong.trim().toUpperCase();
	if (/^[HGD]\d+$/.test(cleaned)) return cleaned;
	return null;
};

export const getPolicyInstances = (
	entry: RawCustomEntry,
): RawCustomInstance[] =>
	entry.surface_instances ??
	entry.instances ?? [
		...(entry.oe_instances ?? []),
		...(entry.nt_instances ?? []),
	];

const toWordAnalysis = (
	strong: string,
	language: DefinitionLanguage,
	words: Record<string, RawWordEntry>,
	roots: Record<string, RawWordEntry>,
	custom: Record<string, RawCustomEntry>,
): WordAnalysis | null => {
	const built = buildLexiconEntryAsset(strong, words, roots, custom);
	if (!built) return null;
	const canonical = words[strong] ?? roots[strong];
	return wordEntryResponse({
		...built.entry,
		instances: built.instances?.instances ?? built.entry.instances,
		has_instances_asset: false,
		derivation: custom[strong]?.derivation ?? canonical?.derivation,
		gloss: custom[strong]?.gloss ?? canonical?.gloss,
	}, language);
};

export const loadLexiconEntryAsset = async (
	strong: string,
): Promise<LexiconEntryAsset | null> => {
	try {
		const shard = await fetchJson<LexiconEntryShard>(
			`/data/${lexiconEntryAssetPath(strong)}`,
		);
		return shard[strong] ?? null;
	} catch {
		return null;
	}
};

export const loadRelatedGloss: RelatedGlossSource = async (
	strong,
	language,
) => {
	const asset = await loadLexiconEntryAsset(strong);
	if (!asset) return null;
	const { wordEntry } = wordEntryResponse(asset, language);
	return wordEntry.fallbackFrom ? null : wordEntry.primaryGloss?.text ?? null;
};

export const loadLexiconInstances = async (
	strong?: string,
): Promise<Partial<WordAnalysis> | null> => {
	const normalizedStrong = normalizeStrong(strong);
	if (!normalizedStrong) return null;

	try {
		const payload = await fetchJson<LexiconInstancesAsset>(
			`/data/${lexiconInstancesAssetPath(normalizedStrong)}`,
		);
		return {
			instances: payload.instances,
			occurrences_count: payload.occurrences_count,
			instance_policy_version: payload.instance_policy_version,
			instance_total: payload.instance_total,
			instance_surface_count: payload.instance_surface_count,
			instance_tier: payload.instance_tier,
			instance_omitted_count: payload.instance_omitted_count,
			has_instances_asset: false,
		};
	} catch {
		return null;
	}
};

export const loadLexiconEntry = async (
	strong?: string,
	language?: DefinitionLanguage,
): Promise<WordAnalysis | null> => {
	const normalizedStrong = normalizeStrong(strong);
	if (!normalizedStrong) return null;

	const selectedLanguage = language ?? "en";
	const asset = await loadLexiconEntryAsset(normalizedStrong);
	if (asset) {
		return wordEntryResponse(asset, selectedLanguage);
	}

	try {
		const [words, roots, custom] = await Promise.all([
			loadWords(),
			loadRoots(),
			loadCustomDefinitions(),
		]);

		return toWordAnalysis(
			normalizedStrong,
			selectedLanguage,
			words,
			roots,
			custom,
		);
	} catch {
		return null;
	}
};

export const prefetchLexiconEntry = (strong?: string): void => {
	const normalizedStrong = normalizeStrong(strong);
	if (!normalizedStrong) return;
	void loadLexiconEntryAsset(normalizedStrong);
};

export const searchLexicon = async (
	query: string,
	options?: { limit?: number; offset?: number },
): Promise<WordAnalysis[]> => {
	const needle = query.trim().toLowerCase();
	if (!needle) return [];

	const [words, roots, custom] = await Promise.all([
		loadWords(),
		loadRoots(),
		loadCustomDefinitions(),
	]);

	const strongKeys = new Set<string>([
		...Object.keys(words),
		...Object.keys(custom),
	]);

	const matches: WordAnalysis[] = [];

	for (const strong of strongKeys) {
		const word = words[strong];
		const customEntry = custom[strong];

		const haystack = [
			strong,
			word?.lemma,
			word?.translit_en,
			word?.translit_es,
			customEntry?.hebrew,
			customEntry?.transliteration_en,
			customEntry?.transliteration_es,
			...(word?.definitions?.flatMap((definition) => [
				definition.text_en,
				definition.text_es,
			]) ?? []),
			...(customEntry?.definitions?.flatMap((definition) => [
				definition.text_en,
				definition.text_es,
				definition.text,
			]) ?? []),
		]
			.filter(Boolean)
			.join(" ")
			.toLowerCase();

		if (!haystack.includes(needle)) continue;

		const analysis = toWordAnalysis(strong, "en", words, roots, custom);
		if (analysis) {
			matches.push(analysis);
		}
	}

	const offset = options?.offset ?? 0;
	const limit = options?.limit ?? 20;
	return matches.slice(offset, offset + limit);
};

export const resetLexiconCaches = (): void => {
	wordsPromise = null;
	rootsPromise = null;
	customPromise = null;
};
