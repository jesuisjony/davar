import { bymChapter, loadBymBook, type BymBook } from "./bym";

const names = new Map(Object.entries({
  "genesis": "Genèse",
  "exodus": "Exode",
  "leviticus": "Lévitique",
  "numbers": "Nombres",
  "deuteronomy": "Deutéronome",
  "joshua": "Josué",
  "judges": "Juges",
  "samuel1": "1 Samuel",
  "samuel2": "2 Samuel",
  "kings1": "1 Rois",
  "kings2": "2 Rois",
  "isaiah": "Ésaïe",
  "jeremiah": "Jérémie",
  "ezekiel": "Ézéchiel",
  "hosea": "Osée",
  "joel": "Joël",
  "amos": "Amos",
  "obadiah": "Abdias",
  "jonah": "Jonas",
  "micah": "Michée",
  "nahum": "Nahum",
  "habakkuk": "Habacuc",
  "zephaniah": "Sophonie",
  "haggai": "Aggée",
  "zechariah": "Zacharie",
  "malachi": "Malachie",
  "psalms": "Psaumes",
  "proverbs": "Proverbes",
  "job": "Job",
  "songofsolomon": "Cantique des cantiques",
  "ruth": "Ruth",
  "lamentations": "Lamentations",
  "ecclesiastes": "Ecclésiaste",
  "esther": "Esther",
  "daniel": "Daniel",
  "ezra": "Esdras",
  "nehemiah": "Néhémie",
  "chronicles1": "1 Chroniques",
  "chronicles2": "2 Chroniques",
  "matthew": "Matthieu",
  "mark": "Marc",
  "luke": "Luc",
  "john": "Jean",
  "acts": "Actes",
  "james": "Jacques",
  "galatians": "Galates",
  "thessalonians1": "1 Thessaloniciens",
  "thessalonians2": "2 Thessaloniciens",
  "corinthians1": "1 Corinthiens",
  "corinthians2": "2 Corinthiens",
  "romans": "Romains",
  "ephesians": "Éphésiens",
  "philippians": "Philippiens",
  "colossians": "Colossiens",
  "philemon": "Philémon",
  "timothy1": "1 Timothée",
  "titus": "Tite",
  "peter1": "1 Pierre",
  "peter2": "2 Pierre",
  "timothy2": "2 Timothée",
  "jude": "Jude",
  "hebrews": "Hébreux",
  "john1": "1 Jean",
  "john2": "2 Jean",
  "john3": "3 Jean",
  "revelation": "Apocalypse"
}));
export function frenchTitle(name: string) {
  return names.get(name.trim().toLowerCase()) ?? name;
}

export type FrenchEdition = { id: string; book: BymBook | null };
export function requestFrenchBook(id: string, read: (path: string) => Promise<BymBook>,
  publish: (edition: FrenchEdition) => void) {
  if (!names.has(id)) return;
  return loadBymBook(read(`bym/${id}.json`), book => publish({ id, book }),
    () => publish({ id, book: null }));
}

const unavailableTranslation = "Traduction BYM indisponible pour cette référence.";

export function hasBymText(language?: string, translation?: string) {
  return language === "fr" && !!translation?.trim() && translation !== unavailableTranslation;
}

export function frenchVerses<T extends { verse: number; chapter: number }>(
  rows: T[], id: string, chapter: number, edition: FrenchEdition | null,
): T[] {
  if (!id) return rows;
  const ready = edition?.id === id;
  const text = ready && bymChapter(edition.book, id, chapter);
  const byNumber = new Map((text || null)?.verses.map(v => [v.verse, v.bym]));
  return rows.map(row => ({
    ...row,
    translation_language: "fr",
    translation_footnotes: undefined,
    translation: (row.chapter === chapter && byNumber.get(row.verse)) ||
      (ready || !names.has(id) ? unavailableTranslation : ""),
  }));
}
