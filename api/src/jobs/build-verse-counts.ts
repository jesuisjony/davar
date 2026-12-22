import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import books from "../services/books.json";

type Verse = { verse: number };
type Chapter = { chapter?: number; number?: number; verses: Verse[] };
const data = join(import.meta.dir, "../../../data");

function countsFor(book: (typeof books)[number]) {
	const chapters = new Map<number, Set<number>>();
	function add(chapter: number, rows: Verse[]) {
		const verses = chapters.get(chapter) ?? new Set<number>();
		for (const { verse } of rows) if (verse > 0) verses.add(verse);
		chapters.set(chapter, verses);
	}
	const files = [join(data, "bym/json", book.id + ".json")];
	if (book.tth) files.push(join(data, "tth/json", book.tth.code + ".json"));
	for (const file of files) {
		if (!existsSync(file)) continue;
		const { chapters: rows }: { chapters: Chapter[] } = JSON.parse(readFileSync(file, "utf8"));
		for (const row of rows) {
			const chapter = row.chapter ?? row.number;
			if (chapter) add(chapter, row.verses);
		}
	}
	if (book.oe) {
		const dir = join(data, "oe", book.oe);
		if (existsSync(dir)) {
			for (const name of readdirSync(dir)) {
				if (/^\d+\.json$/.test(name)) add(parseInt(name, 10), JSON.parse(readFileSync(join(dir, name), "utf8")));
			}
		}
	}
	if (!chapters.size) throw new Error(`No chapters for ${book.id}`);
	return Array.from({ length: chapters.size }, (_, i) => {
		const verses = chapters.get(i + 1);
		if (!verses?.size || Math.max(...verses) !== verses.size) throw new Error(`Incomplete numbering for ${book.id} ${i + 1}`);
		return verses.size;
	});
}

export function buildVerseCounts() {
	return Object.fromEntries(books.map((book) => [book.id, countsFor(book)]));
}

if (import.meta.main) {
	await Bun.write(join(import.meta.dir, "../services/verseCounts.json"), JSON.stringify(buildVerseCounts()) + "\n");
}
