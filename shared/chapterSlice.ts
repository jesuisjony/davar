type VerseRecord = {
	number?: number;
	verse?: number;
	text?: unknown;
	translation?: unknown;
};

type ChapterRecord = {
	number?: number;
	chapter?: number;
	title?: unknown;
	verses?: unknown;
};

export type Ts2009ChapterFile = {
	chapter: number;
	verses: Record<string, string>;
};

export type TthChapterFile = {
	chapter: number;
	title?: string;
	verses: unknown[];
};

const verseText = (verse: VerseRecord): string | null => {
	if (typeof verse.text === "string") return verse.text;
	if (typeof verse.translation === "string") return verse.translation;
	return null;
};

const recordFromVerseList = (verses: unknown[]): Record<string, string> => {
	const record: Record<string, string> = {};
	for (const [index, entry] of verses.entries()) {
		if (!entry || typeof entry !== "object") continue;
		const verse = entry as VerseRecord;
		const verseNumber = Number(verse.number ?? verse.verse ?? index + 1);
		const text = verseText(verse);
		if (!Number.isFinite(verseNumber) || !text) continue;
		record[String(verseNumber)] = text;
	}
	return record;
};

const chapterList = (payload: unknown): ChapterRecord[] | null => {
	if (!payload || typeof payload !== "object") return null;
	const chapters = (payload as { chapters?: unknown }).chapters;
	if (Array.isArray(chapters)) {
		return chapters.filter(
			(entry): entry is ChapterRecord =>
				Boolean(entry) && typeof entry === "object",
		);
	}
	if (!chapters || typeof chapters !== "object") return null;
	return Object.entries(chapters as Record<string, unknown>).map(
		([key, entry]) => {
			if (Array.isArray(entry)) {
				return { chapter: Number(key), verses: entry };
			}
			if (entry && typeof entry === "object") {
				return { chapter: Number(key), ...(entry as ChapterRecord) };
			}
			return { chapter: Number(key) };
		},
	);
};

const matchingChapter = (
	payload: unknown,
	chapter: number,
): ChapterRecord | null => {
	const chapters = chapterList(payload);
	if (!chapters) return null;
	return (
		chapters.find((entry) => {
			const chapterNumber = Number(entry.number ?? entry.chapter);
			return Number.isFinite(chapterNumber) && chapterNumber === chapter;
		}) ?? null
	);
};

export const ts2009ChapterVerseRecord = (
	payload: unknown,
	chapter: number,
): Record<string, string> | null => {
	if (!payload || typeof payload !== "object") return null;
	const record = payload as { chapters?: unknown; verses?: unknown };

	if (!record.chapters && record.verses && typeof record.verses === "object") {
		if (Array.isArray(record.verses)) {
			const verses = recordFromVerseList(record.verses);
			return Object.keys(verses).length > 0 ? verses : null;
		}
		const verses: Record<string, string> = {};
		for (const [key, value] of Object.entries(
			record.verses as Record<string, unknown>,
		)) {
			if (typeof value === "string" && value.trim()) verses[key] = value;
		}
		return Object.keys(verses).length > 0 ? verses : null;
	}

	const match = matchingChapter(payload, chapter);
	if (!match || !Array.isArray(match.verses)) return null;
	const verses = recordFromVerseList(match.verses);
	return Object.keys(verses).length > 0 ? verses : null;
};

export const sliceTs2009Chapter = (
	payload: unknown,
	chapter: number,
): Ts2009ChapterFile | null => {
	const verses = ts2009ChapterVerseRecord(payload, chapter);
	if (!verses) return null;
	return { chapter, verses };
};

export const sliceTthChapter = (
	payload: unknown,
	chapter: number,
): TthChapterFile | null => {
	if (!payload || typeof payload !== "object") return null;
	const record = payload as {
		chapters?: unknown;
		chapter?: unknown;
		title?: unknown;
		verses?: unknown;
	};

	if (!record.chapters && Array.isArray(record.verses)) {
		const chapterNumber = Number(record.chapter ?? chapter);
		if (!Number.isFinite(chapterNumber) || chapterNumber !== chapter) {
			return null;
		}
		const title =
			typeof record.title === "string" && record.title.trim()
				? record.title
				: undefined;
		return { chapter, title, verses: record.verses };
	}

	const match = matchingChapter(payload, chapter);
	if (!match || !Array.isArray(match.verses)) return null;
	const title =
		typeof match.title === "string" && match.title.trim()
			? match.title
			: undefined;
	return { chapter, title, verses: match.verses };
};
