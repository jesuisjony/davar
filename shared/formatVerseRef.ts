import { BOOKS, type BookRecord } from "./books";

type Language = "en" | "es" | "he" | "fr";

const DISPLAY_ABBREV: Record<string, { en: string; es: string }> = {
  genesis: { en: "Gen", es: "Gén" },
  exodus: { en: "Exod", es: "Éx" },
  leviticus: { en: "Lev", es: "Lev" },
  numbers: { en: "Num", es: "Núm" },
  deuteronomy: { en: "Deut", es: "Dt" },
  joshua: { en: "Josh", es: "Jos" },
  judges: { en: "Judg", es: "Jue" },
  ruth: { en: "Ruth", es: "Rut" },
  samuel1: { en: "1 Sam", es: "1 Sam" },
  samuel2: { en: "2 Sam", es: "2 Sam" },
  kings1: { en: "1 Kgs", es: "1 Re" },
  kings2: { en: "2 Kgs", es: "2 Re" },
  chronicles1: { en: "1 Chr", es: "1 Cró" },
  chronicles2: { en: "2 Chr", es: "2 Cró" },
  ezra: { en: "Ezra", es: "Esd" },
  nehemiah: { en: "Neh", es: "Neh" },
  esther: { en: "Esth", es: "Est" },
  job: { en: "Job", es: "Job" },
  psalms: { en: "Ps", es: "Sal" },
  proverbs: { en: "Prov", es: "Prov" },
  ecclesiastes: { en: "Eccl", es: "Ecl" },
  songofsolomon: { en: "Song", es: "Cnt" },
  isaiah: { en: "Isa", es: "Is" },
  jeremiah: { en: "Jer", es: "Jer" },
  lamentations: { en: "Lam", es: "Lam" },
  ezekiel: { en: "Ezek", es: "Ez" },
  daniel: { en: "Dan", es: "Dn" },
  hosea: { en: "Hos", es: "Os" },
  joel: { en: "Joel", es: "Jl" },
  amos: { en: "Amos", es: "Am" },
  obadiah: { en: "Obad", es: "Abd" },
  jonah: { en: "Jonah", es: "Jon" },
  micah: { en: "Mic", es: "Miq" },
  nahum: { en: "Nah", es: "Nah" },
  habakkuk: { en: "Hab", es: "Hab" },
  zephaniah: { en: "Zeph", es: "Sof" },
  haggai: { en: "Hag", es: "Ag" },
  zechariah: { en: "Zech", es: "Zac" },
  malachi: { en: "Mal", es: "Mal" },
  matthew: { en: "Matt", es: "Mt" },
  mark: { en: "Mark", es: "Mc" },
  luke: { en: "Luke", es: "Lc" },
  john: { en: "John", es: "Jn" },
  acts: { en: "Acts", es: "Hch" },
  romans: { en: "Rom", es: "Rom" },
  corinthians1: { en: "1 Cor", es: "1 Cor" },
  corinthians2: { en: "2 Cor", es: "2 Cor" },
  galatians: { en: "Gal", es: "Gál" },
  ephesians: { en: "Eph", es: "Ef" },
  philippians: { en: "Phil", es: "Flp" },
  colossians: { en: "Col", es: "Col" },
  thessalonians1: { en: "1 Thess", es: "1 Tes" },
  thessalonians2: { en: "2 Thess", es: "2 Tes" },
  timothy1: { en: "1 Tim", es: "1 Tim" },
  timothy2: { en: "2 Tim", es: "2 Tim" },
  titus: { en: "Titus", es: "Tit" },
  philemon: { en: "Phlm", es: "Flm" },
  hebrews: { en: "Heb", es: "Heb" },
  james: { en: "Jas", es: "Stg" },
  peter1: { en: "1 Pet", es: "1 Pe" },
  peter2: { en: "2 Pet", es: "2 Pe" },
  john1: { en: "1 John", es: "1 Jn" },
  john2: { en: "2 John", es: "2 Jn" },
  john3: { en: "3 John", es: "3 Jn" },
  jude: { en: "Jude", es: "Jud" },
  revelation: { en: "Rev", es: "Ap" },
};

const bookByAlias = new Map<string, BookRecord>();
for (const book of BOOKS) {
  const aliases = [
    book.id,
    book.oe,
    book.usfx,
    DISPLAY_ABBREV[book.id].en,
    book.id.replace(/^(.+)([123])$/, "$2$1"),
  ];
  if (book.id === "exodus") aliases.push("Ex");
  for (const alias of aliases) {
    if (alias) bookByAlias.set(alias.toLowerCase().replaceAll(" ", ""), book);
  }
}

const readReference = (raw: string) => {
  const match = raw.trim().match(
    /^(Hutter )?([1-3]?\s*[a-z]+[1-3]?)(?:\.\s*|\s+)(\d+)[.:](\d+)((?:[-–,;]\s*(?:\d+:)?\d+)*)(?:\s+[\u0590-\u05ff ]+)?$/i,
  );
  if (!match) return null;
  const [, source, alias, chapterText, verseText, suffix] = match;
  const book = bookByAlias.get(alias.toLowerCase().replace(/\s+/g, ""));
  const chapter = Number(chapterText);
  const verse = Number(verseText);
  if (!book || !Number.isSafeInteger(chapter) || !Number.isSafeInteger(verse)) {
    return null;
  }
  if (chapter < 1 || verse < 1) return null;
  return { source, book, chapter, verse, suffix };
};

export const parseVerseReference = (raw: string): string | null => {
  const ref = readReference(raw);
  return ref ? `${ref.book.id}-${ref.chapter}-${ref.verse}` : null;
};

export const formatVerseRef = (raw: string, lang: Language = "en"): string => {
  const ref = readReference(raw);
  if (!ref) return raw;
  const { source, book, chapter, verse, suffix } = ref;
  const label = lang === "he" ? book.hebrew_name : DISPLAY_ABBREV[book.id][lang === "fr" ? "en" : lang];
  return `${source ?? ""}${label} ${chapter}:${verse}${suffix}`;
};
