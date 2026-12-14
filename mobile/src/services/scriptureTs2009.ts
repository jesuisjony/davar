import { staticDataRequest, ts2009Request } from "@/src/services/api";
import { ts2009ChapterVerseRecord } from "@davar/shared/chapterSlice";
import {
  ts2009BookAssetPath,
  ts2009BookFileName,
  ts2009BookFileStems,
} from "@davar/shared/scripturePaths";
import { ts2009ChapterAssetPath } from "@davar/shared/staticDataPaths";

// Chapter-level cache for TS2009 static JSON (matches web approach)
const ts2009ChapterCache = new Map<
  string,
  Promise<Map<number, string> | null>
>();
let ts2009ChapterFilesUnavailable = false;
let ts2009ApiChaptersUnavailable = false;

type Ts2009BookVerse = {
  number?: number;
  verse?: number;
  text?: unknown;
  translation?: unknown;
};

type Ts2009BookChapter = {
  number?: number;
  chapter?: number;
  verses?: Ts2009BookVerse[];
};

type Ts2009BookPayload = {
  chapters?:
    | Ts2009BookChapter[]
    | Record<string, Ts2009BookChapter | Ts2009BookVerse[]>;
};

const fetchTs2009ChapterFromBookFile = async (
  bookId: string,
  chapter: number,
): Promise<Map<number, string> | null> => {
  for (const fileStem of ts2009BookFileStems(bookId)) {
    try {
      let staticBook: Ts2009BookPayload;
      try {
        staticBook = await ts2009Request<Ts2009BookPayload>(
          ts2009BookFileName(fileStem),
        );
      } catch {
        staticBook = await staticDataRequest<Ts2009BookPayload>(
          ts2009BookAssetPath(fileStem),
        );
      }

      const chapterVerses = ts2009ChapterVerseRecord(staticBook, chapter);
      const verseMap = chapterVerses ? verseMapFromRecord(chapterVerses) : null;
      if (verseMap) return verseMap;
    } catch {
      // Keep probing candidate names.
    }
  }

  return null;
};

const verseMapFromRecord = (
  verses: Record<string, string>,
): Map<number, string> | null => {
  const verseMap = new Map<number, string>();
  for (const [verseKey, translation] of Object.entries(verses)) {
    const verseNumber = Number(verseKey);
    if (Number.isFinite(verseNumber) && translation) {
      verseMap.set(verseNumber, translation);
    }
  }
  return verseMap.size > 0 ? verseMap : null;
};

export const resetTs2009ChapterCacheForTests = (): void => {
  ts2009ChapterCache.clear();
  ts2009ChapterFilesUnavailable = false;
  ts2009ApiChaptersUnavailable = false;
};

export const fetchTs2009ChapterStatic = (
  bookId: string,
  chapter: number,
): Promise<Map<number, string> | null> => {
  const cacheKey = `${bookId}:${chapter}`;

  const cached = ts2009ChapterCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const promise = (async (): Promise<Map<number, string> | null> => {
    if (!ts2009ApiChaptersUnavailable) {
      const stem = ts2009BookFileStems(bookId)[0];
      if (stem) {
        try {
          const payload = await ts2009Request<unknown>(
            `${stem}/${chapter}.json`,
          );
          const verses = ts2009ChapterVerseRecord(payload, chapter);
          const verseMap = verses ? verseMapFromRecord(verses) : null;
          if (verseMap) return verseMap;
        } catch {
          ts2009ApiChaptersUnavailable = true;
        }
      }
    }

    if (!ts2009ChapterFilesUnavailable) {
      try {
        const staticChapter = await staticDataRequest<{
          verses?: Record<string, string>;
        }>(ts2009ChapterAssetPath(bookId, chapter));
        const verseMap = verseMapFromRecord(staticChapter.verses ?? {});
        if (verseMap) return verseMap;
      } catch {
        // Chapter files are unpublished. Later chapters go straight to the book file.
        ts2009ChapterFilesUnavailable = true;
      }
    }

    return fetchTs2009ChapterFromBookFile(bookId, chapter);
  })();

  ts2009ChapterCache.set(cacheKey, promise);
  return promise;
};
