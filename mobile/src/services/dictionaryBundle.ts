import {
  buildLexiconAssets,
  enrichLexiconEntry,
  type InterlinearEntry,
  type LexiconEntryAsset,
  mapLexiconDefinitions,
} from "@davar/shared/lexiconAssets";
import type { LexiconResponse } from "@/src/types/api";

type LexiconSources = Parameters<typeof buildLexiconAssets>;

export interface DictionaryBundle {
  interlinear?: Record<string, InterlinearEntry>;
  words?: LexiconSources[0];
  roots: LexiconSources[1];
  custom_definitions: LexiconSources[2];
  prefixes: Record<string, unknown>;
}

const LANGUAGES = ["en", "es", "fr", "he"] as const;

const toOfflineEntry = (entry: LexiconEntryAsset): LexiconResponse => ({
  strong_number: entry.strong_number,
  hebrew: entry.hebrew,
  translit_en: entry.translit_en,
  translit_es: entry.translit_es,
  derivation: entry.derivation,
  definitions: LANGUAGES.flatMap((language) => {
    const rows = mapLexiconDefinitions(entry.definitions, language);
    if (language === "fr" && !rows.length && entry.gloss?.fr?.trim()) {
      return [{ text: entry.gloss.fr, source: "gloss", language }];
    }
    return rows;
  }),
  root: entry.root,
  root_strong: entry.root_strong,
  root_definitions: [],
  occurrences_count: entry.occurrences_count,
  instances: [],
});

export const buildLexiconEntries = (
  bundle: DictionaryBundle,
): LexiconResponse[] => {
  const { shards } = buildLexiconAssets(
    bundle.words ?? {},
    bundle.roots ?? {},
    bundle.custom_definitions ?? {},
  );
  return Object.values(shards).flatMap((shard) =>
    Object.values(shard).map((entry) => {
      const extra = bundle.interlinear?.[entry.strong_number];
      if (extra) enrichLexiconEntry(entry, extra);
      return toOfflineEntry(entry);
    }),
  );
};
