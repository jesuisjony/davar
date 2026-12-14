import { z } from "zod";
import { DomainError } from "../lib/errors.js";
import books from "./books.json";

export const SCRIPTURE_ATTRIBUTION = {
	TS2009: "Scripture taken from The Scriptures, Copyright by Institute for Scripture Research. Used by permission.",
	TTH: "Texto tomado de la Traducción Textual del Hebreo, Copyright por Natanael Doldan. Usado con permiso.",
};

export const scriptureRequest = z.object({
	translation: z.enum(["TS2009", "TTH"]),
	reference: z.object({
		book_id: z.string().describe("Davar book ID, for example genesis, psalms or samuel1"),
		chapter: z.number().int().positive(),
		verse: z.number().int().positive().optional(),
		end_verse: z.number().int().positive().optional(),
	}),
});

const bookSchema = z.object({
	chapters: z.array(z.object({
		chapter: z.number().optional(),
		number: z.number().optional(),
		verses: z.array(z.unknown()),
	})),
});

const tthVerse = z.object({ verse: z.number(), tth: z.string() });
const tsVerse = z.object({
	number: z.number(),
	text: z.string().optional(),
	translation: z.string().optional(),
});

export type LoadBook = (url: string) => Promise<unknown>;

const fetchBook: LoadBook = async (url) => {
	const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
	if (!response.ok) throw new DomainError("scripture_unavailable", 503);
	return response.json();
};

export async function scripture(
	request: z.infer<typeof scriptureRequest>,
	loadBook: LoadBook = fetchBook,
) {
	const { reference, translation } = request;
	const { book_id, chapter, verse, end_verse } = reference;
	if (end_verse !== undefined && (verse === undefined || verse > end_verse)) {
		throw new DomainError("invalid_verse_range");
	}
	const book = books.find((item) => item.id === book_id);
	if (!book || chapter > book.chapters) throw new DomainError("invalid_reference");
	const path = translation === "TS2009"
		? `api/ts2009/${book.ts2009.anglicized}`
		: book.tth?.code && `data/tth/${book.tth.code}`;
	if (!path) throw new DomainError("translation_unavailable", 404);
	const { chapters } = bookSchema.parse(await loadBook(`https://davar.bible/${path}.json`));
	const selected = chapters.find((item) => (item.chapter ?? item.number) === chapter);
	if (!selected) throw new DomainError("chapter_not_found", 404);
	const verses = selected.verses
		.map((row) => {
			if (translation === "TTH") {
				const { verse, tth } = tthVerse.parse(row);
				return { verse, text: tth };
			}
			const entry = tsVerse.parse(row);
			const text = entry.translation ?? entry.text;
			if (text === undefined) throw new DomainError("scripture_unavailable", 503);
			return { verse: entry.number, text };
		})
		.filter((item) => verse === undefined || (item.verse >= verse && item.verse <= (end_verse ?? verse)));
	if (!verses.length) throw new DomainError("verse_not_found", 404);
	const limit = translation === "TS2009" ? 100 : verses.length;
	return {
		...request,
		attribution: SCRIPTURE_ATTRIBUTION[translation],
		verses: verses.slice(0, limit),
		truncated: verses.length > limit,
	};
}
