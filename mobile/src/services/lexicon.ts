import { cleanLexicalText } from "@davar/shared/greekText";
import type { RelatedGlossSource } from "@davar/shared/contextualRelationships";
import { instanceSurface } from "@davar/shared/instanceSurface";
import {
  mapLexiconDefinitions,
  type LexiconDefinitionAsset,
  structureMappedDefinitions,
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
import { fetchLexiconEntry } from "@/src/services/database";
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

const localizedDefinitions = (
  definitions: LexiconDefinitionAsset[] | undefined,
  language: "en" | "es" | "he" | "fr",
  frenchGloss?: string,
): LexiconResponse["definitions"] => {
  const rows = mapLexiconDefinitions(definitions, language);
  if (rows.length || language !== "fr") return rows;
  if (frenchGloss?.trim()) return [{ text: frenchGloss, language, source: "gloss" }];
  return mapLexiconDefinitions(definitions, "en");
};

const toResponseFromAsset = (
  entry: LexiconEntryAsset,
  language: "en" | "es" | "he" | "fr",
): LexiconResponse => {
  const structured = structureMappedDefinitions(
    localizedDefinitions(entry.definitions, language, entry.gloss?.fr),
  );
  const rootStructured = structureMappedDefinitions(
    localizedDefinitions(entry.root_definitions, language),
  );
  return {
    derivation: entry.derivation,
    strong_number: entry.strong_number,
    hebrew: entry.hebrew,
    translit_en: entry.translit_en,
    translit_es: entry.translit_es,
    definitions: structured.gloss,
    gloss: structured.gloss,
    senses: structured.senses.length > 0 ? structured.senses : undefined,
    fuller_definitions:
      structured.fuller.length > 0 ? structured.fuller : undefined,
    study_definitions:
      structured.study.length > 0 ? structured.study : undefined,
    root: entry.root,
    root_strong: entry.root_strong,
    root_translit_en: entry.root_translit_en,
    root_translit_es: entry.root_translit_es,
    root_definitions: rootStructured.gloss,
    occurrences_count: entry.occurrences_count,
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
  const structured = structureMappedDefinitions(
    localizedDefinitions([
      ...(customEntry?.definitions ?? []),
      ...(dictionaryEntry?.definitions ?? []),
    ], language),
  );
  const rootStructured = structureMappedDefinitions(
    localizedDefinitions(rootEntry?.definitions, language),
  );

  return {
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
    definitions: structured.gloss,
    gloss: structured.gloss,
    senses: structured.senses.length > 0 ? structured.senses : undefined,
    fuller_definitions:
      structured.fuller.length > 0 ? structured.fuller : undefined,
    study_definitions:
      structured.study.length > 0 ? structured.study : undefined,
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
    root_definitions: rootStructured.gloss,
    occurrences_count: surface.total,
    instances: surface.instances,
  };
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

export const loadRelatedGloss: RelatedGlossSource = async (strong, language) => {
  const online = await loadLexiconEntryFromStatic(strong, language).catch(
    () => null,
  );
  if (online) return online.gloss?.[0]?.text ?? null;

  const offline = await fetchLexiconEntry(strong);
  if (!offline) return null;
  const rows = (offline.definitions as LexiconResponse["definitions"]).filter(
    (definition) => definition.language === language,
  );
  return structureMappedDefinitions(rows).gloss[0]?.text ?? null;
};

export const prefetchLexiconEntry = (strong?: string): void => {
  if (!strong) return;
  void loadLexiconEntryAsset(strong);
};

export type GreekLexiconEntry = {
  derivation?: string;
  gloss?: LexiconEntryAsset["gloss"];
  strong?: string;
  lemma?: string;
  translit_en?: string;
  translit_es?: string;
  translit_he?: string;
  definitions?: Partial<
    Record<
      "en" | "es" | "he" | "fr",
      {
        short?: string | null;
        fuller?: string | null;
        source?: string;
        review_status?: "approved" | "imported" | "draft" | "blocked";
        license?: string;
      }
    >
  >;
  occurrences_count?: number;
  instances?: {
    book: string;
    chapter: number;
    verse?: number | null;
    verse_id?: string;
    index: number;
  }[];
};

export const toGreekLexiconResponse = (
  entry: GreekLexiconEntry,
  strong: string,
  language: "en" | "es" | "he" | "fr",
  customEntry: Pick<LexiconResponse, "derivation" | "definitions">,
): LexiconResponse => {
  const localized = entry.definitions?.[language];
  const english = entry.definitions?.en;
  const merged = [...customEntry.definitions];
  let selected = localized;
  if (!selected?.short && !selected?.fuller) {
    const gloss = language === "fr" && entry.gloss?.fr?.trim();
    if (gloss) selected = { short: gloss, source: "gloss" };
    else if (language !== "fr" || !merged.length) selected = english;
  }
  if (selected?.short) {
    merged.push({
      language: selected === english ? "en" : language,
      license: selected.license,
      review_status: selected.review_status,
      role: "short",
      source: selected.source ?? "stepbible-tbesg",
      text: cleanLexicalText(selected.short),
    });
  }
  if (selected?.fuller && selected.fuller !== selected.short) {
    merged.push({
      language: selected === english ? "en" : language,
      license: selected.license,
      review_status: selected.review_status,
      role: "fuller",
      source: selected.source ?? "stepbible-tbesg",
      text: cleanLexicalText(selected.fuller),
    });
  }
  const structured = structureMappedDefinitions(merged);
  const surface = instanceSurface({
    instance_total: entry.occurrences_count,
    instances: entry.instances?.map((row) => ({
      book: row.book,
      chapter: row.chapter,
      verse: row.verse ?? undefined,
    })),
  });
  return {
    derivation: entry.derivation ?? customEntry.derivation,
    definitions: structured.gloss,
    full_definition: selected?.fuller
      ? cleanLexicalText(selected.fuller)
      : undefined,
    fuller_definitions:
      structured.fuller.length > 0 ? structured.fuller : undefined,
    gloss: structured.gloss,
    greek: entry.lemma,
    instances: surface.instances,
    lemma: entry.lemma,
    lemma_translit_en: entry.translit_en,
    lemma_translit_es: entry.translit_es,
    lemma_translit_he: entry.translit_he,
    occurrences_count: surface.total,
    senses: structured.senses.length > 0 ? structured.senses : undefined,
    short_meaning: selected?.short
      ? cleanLexicalText(selected.short)
      : undefined,
    source_language: "greek",
    strong_number: entry.strong ?? strong,
    study_definitions:
      structured.study.length > 0 ? structured.study : undefined,
    translit_en: entry.translit_en,
    translit_es: entry.translit_es,
    translit_he: entry.translit_he,
  };
};
