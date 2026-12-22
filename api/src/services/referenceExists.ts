import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import books from "./books.json";

type Verse = { verse: number };
type Chapter = { chapter?: number; number?: number; verses: Verse[] };
const data = join(import.meta.dir, "../../../data");
const index = new Map<string, Map<number, Set<number>>>();

function chaptersOf(book: (typeof books)[number]) {
	const cached = index.get(book.id);
	if (cached) return cached;
	const chapters = new Map<number, Set<number>>();
	const files = [join(data, "bym/json", book.id + ".json")];
	if (book.tth) files.push(join(data, "tth/json", book.tth.code + ".json"));
	for (const file of files) {
		if (!existsSync(file)) continue;
		const { chapters: rows }: { chapters: Chapter[] } = JSON.parse(readFileSync(file, "utf8"));
		for (const row of rows) {
			const number = row.chapter ?? row.number;
			if (!number) continue;
			const verses = chapters.get(number) ?? new Set<number>();
			for (const { verse } of row.verses) verses.add(verse);
			chapters.set(number, verses);
		}
	}
	index.set(book.id, chapters);
	return chapters;
}

export function referenceExists(id: string, chapter: number, verse?: number, end = verse): boolean {
	const book = books.find((item) => item.id === id);
	if (!book || chapter < 1) return false;
	const chapters = chaptersOf(book);
	const verses = chapters.get(chapter) ?? new Set<number>();
	function includesReference() {
		if (verse === undefined || end === undefined) return verses.size > 0;
		if (verse < 1 || end < verse || end - verse >= verses.size) return false;
		for (let n = verse; n <= end; n++) {
			if (!verses.has(n)) return false;
		}
		return true;
	}
	if (includesReference()) return true;
	if (!book.oe) return false;
	const file = join(data, "oe", book.oe, chapter + ".json");
	if (!existsSync(file)) return false;
	const rows: Verse[] = JSON.parse(readFileSync(file, "utf8"));
	for (const row of rows) verses.add(row.verse);
	chapters.set(chapter, verses);
	return includesReference();
}
