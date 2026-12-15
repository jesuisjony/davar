import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type BymBook, bymBooks, bymChapter } from "@davar/shared/bym";

function load(id: string): BymBook {
	return JSON.parse(
		readFileSync(
			join(import.meta.dir, "../../../../data/bym/json", `${id}.json`),
			"utf8",
		),
	);
}

test("BYM books retain chapter and verse numbering and text", () => {
	expect(new Set(bymBooks.map((item) => item.book_id)).size).toBe(66);
	let chapters = 0;
	for (const info of bymBooks) {
		const data = load(info.book_id);
		expect(data.book_info).toEqual(info);
		expect(data.chapters.length).toBe(info.total_chapters);
		for (const [index, chapter] of data.chapters.entries()) {
			chapters++;
			expect(chapter.chapter).toBe(index + 1);
			expect(chapter.verses.length).toBeGreaterThan(0);
			for (const [i, verse] of chapter.verses.entries()) {
				expect(verse.verse).toBe(i + 1);
				expect(verse.bym.trim()).not.toBe("");
			}
		}
	}
	expect(chapters).toBe(1189);
});

test("an earlier book cannot leak into a later selection", () => {
	const genesis = load("genesis");
	expect(bymChapter(genesis, "john", 1)).toBeNull();
	expect(bymChapter(genesis, "genesis", 1)?.verses[0].bym).toContain(
		"Au commencement",
	);
	expect(bymChapter(load("john"), "john", 1)?.verses[0].bym).toContain(
		"Au commencement était le Logos",
	);
	expect(
		bymChapter(load("revelation"), "revelation", 22)?.verses.at(-1)?.verse,
	).toBe(21);
});
