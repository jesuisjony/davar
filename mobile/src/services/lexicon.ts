import { wordEntryResponse } from "@davar/shared/wordEntryResponse";
import type { RelatedGlossSource } from "@davar/shared/contextualRelationships";
import { instanceSurface } from "@davar/shared/instanceSurface";
import {
  type LexiconDefinitionAsset,
  type LexiconEntryAsset,
  type LexiconEntryShard,
  type LexiconInstancesAsset,
} from "@davar/shared/lexiconAssets";
import {
  lexiconEntryAssetPath,
  lexiconInstancesAssetPath,
  normalizeStrongNumber,
} from "@davar/shared/staticDataPaths";
import { staticDataRequest } from "@/src/services/api";
import { fetchLexiconEntry, type LexiconRow } from "@/src/services/database";
import type { LexiconResponse } from "@/src/types/api";

type StaticDictionaryEntry = {
  strong_number?: string;
  lemma?: string;
  translit_en?: string;
  translit_es?: string;
  transliteration_en?: string;
  transliteration_es?: string;
  definitions?: LexiconDefinitionAsset[];
  derivation?: string;
  gloss?: LexiconEntryAsset["gloss"];
  root_ref?: string;
  root_strong?: string;
  occurrences?: {
    total?: number;
    references?: string[];
    surface_references?: string[];
  };
};

type StaticCustomDefinition = {
  instance_total?: number;
  surface_instances?: { book?: string; chapter?: number; verse?: number; text?: string }[];
  instances?: { book?: string; chapter?: number; verse?: number; text?: string }[];
  oe_instances?: { book?: string; chapter?: number; verse?: number; text?: string }[];
  strong_number?: string;
  hebrew?: string;
  transliteration_en?: string;
  transliteration_es?: string;
  definitions?: LexiconDefinitionAsset[];
  derivation?: string;
  gloss?: LexiconEntryAsset["gloss"];
  root?: string;
  root_strong?: string;
  manual_instances?: string[];
  nt_instances?: { book?: string; chapter?: number; verse?: number; text?: string }[];
};

const getRootLemma = (
  rootEntry: StaticDictionaryEntry | StaticCustomDefinition | undefined,
): string | undefined => {
  if (!rootEntry) {
    return undefined;
  }
  if ("lemma" in rootEntry && typeof rootEntry.lemma === "string") {
    return rootEntry.lemma;
  }
  if ("hebrew" in rootEntry && typeof rootEntry.hebrew === "string") {
    return rootEntry.hebrew;
  }
  return undefined;
};

const normalizeStrongKey = (value: string): string =>
  value.toUpperCase().replace(/\s+/g, "");

const resolveStrongKey = <T,>(
  dictionary: Record<string, T>,
  lookup: string,
): string | null => {
  if (lookup in dictionary) {
    return lookup;
  }

  const target = normalizeStrongKey(lookup);
  for (const key of Object.keys(dictionary)) {
    if (normalizeStrongKey(key) === target) {
      return key;
    }
  }

  return null;
};

const toResponseFromAsset = (
  entry: LexiconEntryAsset,
  language: "en" | "es" | "he" | "fr",
): LexiconResponse => {
  return {
    ...wordEntryResponse(entry, language),
    instances: (entry.instances ?? []).map((instance) =>
      typeof instance === "string" ? instance : instance.verse,
    ),
  };
};

export const loadLexiconEntryAsset = async (
  strong: string,
): Promise<LexiconEntryAsset | null> => {
  const normalized = normalizeStrongNumber(strong);
  if (!normalized) return null;

  try {
    const shard = await staticDataRequest<LexiconEntryShard>(
      lexiconEntryAssetPath(normalized),
    );
    return shard[normalized] ?? null;
  } catch {
    return null;
  }
};

export const loadLexiconInstances = async (
  strong: string,
): Promise<Partial<LexiconResponse> | null> => {
  const normalized = normalizeStrongNumber(strong);
  if (!normalized) return null;

  try {
    const payload = await staticDataRequest<LexiconInstancesAsset>(
      lexiconInstancesAssetPath(normalized),
    );
    return {
      instances: payload.instances.map((instance) =>
        typeof instance === "string" ? instance : instance.verse,
      ),
      occurrences_count: payload.occurrences_count,
    };
  } catch {
    return null;
  }
};

const loadLexiconEntryFromFullDictionaries = async (
  strong: string,
  language: "en" | "es" | "he" | "fr",
): Promise<LexiconResponse | null> => {
  const [words, roots, custom] = await Promise.all([
    staticDataRequest<Record<string, StaticDictionaryEntry>>("dict/words.json"),
    staticDataRequest<Record<string, StaticDictionaryEntry>>("dict/roots.json"),
    staticDataRequest<Record<string, StaticCustomDefinition>>(
      "dict/custom_definitions.json",
    ),
  ]);

  const customKey = resolveStrongKey(custom, strong);
  const customEntry = customKey ? custom[customKey] : undefined;
  const wordKey = resolveStrongKey(words, strong);
  const rootDictionaryKey = resolveStrongKey(roots, strong);
  const dictionaryEntry = wordKey
    ? words[wordKey]
    : rootDictionaryKey
      ? roots[rootDictionaryKey]
      : undefined;

  if (!customEntry && !dictionaryEntry) {
    return null;
  }

  const rootStrong =
    customEntry?.root_strong ??
    dictionaryEntry?.root_ref ??
    dictionaryEntry?.root_strong ??
    (dictionaryEntry
      ? (customEntry?.strong_number ?? dictionaryEntry?.strong_number ?? strong)
      : undefined);

  const rootEntry = rootStrong
    ? (roots[resolveStrongKey(roots, rootStrong) ?? ""] ??
      words[resolveStrongKey(words, rootStrong) ?? ""] ??
      custom[resolveStrongKey(custom, rootStrong) ?? ""])
    : undefined;

  const surface = instanceSurface(customEntry, dictionaryEntry?.occurrences);
  return toResponseFromAsset({
    definitions: [
      ...(customEntry?.definitions ?? []),
      ...(dictionaryEntry?.definitions ?? []),
    ],
    gloss: customEntry?.gloss ?? dictionaryEntry?.gloss,
    derivation: customEntry?.derivation ?? dictionaryEntry?.derivation,
    strong_number:
      customEntry?.strong_number ?? dictionaryEntry?.strong_number ?? strong,
    hebrew: customEntry?.hebrew ?? dictionaryEntry?.lemma,
    translit_en:
      customEntry?.transliteration_en ??
      dictionaryEntry?.translit_en ??
      dictionaryEntry?.transliteration_en,
    translit_es:
      customEntry?.transliteration_es ??
      dictionaryEntry?.translit_es ??
      dictionaryEntry?.transliteration_es,
    root: customEntry?.root ?? getRootLemma(rootEntry),
    root_strong: rootStrong,
    root_translit_en:
      rootEntry && "translit_en" in rootEntry
        ? rootEntry.translit_en
        : rootEntry?.transliteration_en,
    root_translit_es:
      rootEntry && "translit_es" in rootEntry
        ? rootEntry.translit_es
        : rootEntry?.transliteration_es,
    root_definitions: rootEntry?.definitions,
    occurrences_count: surface.total,
    instances: surface.instances,
  }, language);
};

export const loadLexiconEntryFromStatic = async (
  strong: string,
  language: "en" | "es" | "he" | "fr",
): Promise<LexiconResponse | null> => {
  const asset = await loadLexiconEntryAsset(strong);
  if (asset) {
    return toResponseFromAsset(asset, language);
  }

  return loadLexiconEntryFromFullDictionaries(strong, language);
};

const normalizeOfflineInstances = (occurrences: unknown): string[] => {
  if (Array.isArray(occurrences)) {
    return occurrences
      .map((value) => {
        if (typeof value === "string") {
          return value;
        }
        if (value && typeof value === "object") {
          const verse = (value as { verse?: unknown }).verse;
          return typeof verse === "string" ? verse : null;
        }
        return null;
      })
      .filter((value): value is string => value !== null);
  }

  if (occurrences && typeof occurrences === "object") {
    const references = (occurrences as { references?: unknown }).references;
    if (Array.isArray(references)) {
      return references.filter(
        (value): value is string => typeof value === "string",
      );
    }
  }

  return [];
};

const getOfflineOccurrencesCount = (
  occurrences: unknown,
  instances: string[],
): number => {
  if (occurrences && typeof occurrences === "object") {
    const total = (occurrences as { total?: unknown }).total;
    if (typeof total === "number" && Number.isFinite(total) && total >= 0) {
      return total;
    }
  }

  return instances.length;
};

export const offlineWordAsset = (row: LexiconRow): LexiconEntryAsset => {
  const instances = normalizeOfflineInstances(row.occurrences);
  const definitions: LexiconDefinitionAsset[] = [];
  const gloss: LexiconEntryAsset["gloss"] = {};
  for (const item of row.definitions as LexiconResponse["definitions"]) {
    if (item.review_status === "blocked") continue;
    const { text, language, ...metadata } = item;
    if (item.source === "gloss" && (language === "en" || language === "es" || language === "fr")) {
      gloss[language] = text;
    } else {
      definitions.push({ ...metadata, [`text_${language}`]: text });
    }
  }
  return {
    strong_number: row.strong,
    hebrew: row.hebrew ?? undefined,
    derivation: row.derivation,
    definitions,
    gloss,
    root: row.root ?? undefined,
    root_strong: row.root_strong ?? undefined,
    occurrences_count: getOfflineOccurrencesCount(row.occurrences, instances),
    instances,
  };
};

export const loadOfflineLexiconEntry = async (
  strong: string,
  language: "en" | "es" | "he" | "fr",
) => {
  const row = await fetchLexiconEntry(strong);
  return row ? toResponseFromAsset(offlineWordAsset({ ...row, strong }), language) : null;
};

export const loadRelatedGloss: RelatedGlossSource = async (strong, language) => {
  const online = await loadLexiconEntryFromStatic(strong, language).catch(
    () => null,
  );
  const entry = online ?? await loadOfflineLexiconEntry(strong, language);
  return entry?.wordEntry?.fallbackFrom ? null : entry?.wordEntry?.primaryGloss?.text ?? null;
};

export const prefetchLexiconEntry = (strong?: string): void => {
  if (!strong) return;
  void loadLexiconEntryAsset(strong);
};
