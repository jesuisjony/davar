import { greekReleaseBasePath } from "./greekBesorah";

export const lxxPath = `${greekReleaseBasePath()}/lxx.json`;

const headings: Record<string, string> = {
  en: "Hebrew equivalents (Septuagint)",
  es: "Equivalentes hebreos (Septuaginta)",
  he: "מקבילות בעברית (תרגום השבעים)",
  fr: "Équivalents hébreux (Septante)",
};

export const lxxHeading = (language: string) => headings[language] ?? headings.en;

type Equivalent = {
  id: string;
  lemma: string;
  transliteration: string;
  count: number;
  en: string;
  es: string;
  fr?: string;
  he?: string;
};

type Mapping = Record<string, Equivalent[]>;
type FetchJson = <T>(path: string) => Promise<T>;
const mappings = new WeakMap<FetchJson, Promise<Mapping>>();

export async function loadLxx(
  book: string | undefined,
  strong: string | undefined,
  language: string,
  fetchJson: FetchJson,
) {
  if (!book || !/^(matthew|mark|luke|john)$/i.test(book)) return [];
  const digits = strong?.match(/^G(\d+)[A-Za-z]?$/)?.[1];
  if (!digits) return [];
  let mapping = mappings.get(fetchJson);
  if (!mapping) {
    mapping = fetchJson<Mapping>(lxxPath).catch(() => {
      mappings.delete(fetchJson);
      return {};
    });
    mappings.set(fetchJson, mapping);
  }
  const rows = (await mapping)[`G${Number(digits)}`] ?? [];
  const locale = language === "es" || language === "fr" || language === "he" ? language : "en";
  return rows.map(({ id, lemma, transliteration, count, ...glosses }) => ({
    id, lemma, transliteration, count, gloss: glosses[locale] || glosses.en,
  }));
}
