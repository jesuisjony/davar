import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { AnswerLocale } from "./commentaryText.js";
import type { EvidenceItem } from "./knowledge/index.js";
import books from "./books.json";
import { SCRIPTURE_ATTRIBUTION } from "./scripture.js";

const WORD = /[\p{L}\p{N}]+/gu;
const REFERENCE = /(?:^|[^\p{L}\p{N}])((?:[1-3]\s+)?\p{Lu}[\p{L}'’]+(?:\s+\p{Lu}[\p{L}'’]+)?\s+\d+:\d+)/gu;
const MAX_VERSES = 6;
const NEIGHBOR = 12;
const RARE_DF = 60;

const STOP = new Set(
	`el la los las lo le les un una unos unas y o u de del al a en con por para su sus se es son ser como mas pero ya tu mi me te yo
	the and of to in it for on as at be is are was were this that with from by not or an
	what which who whom whose how why when
	dijo dice dicho decir said says saying
	quien quienes
	envio enviar enviado enviaron enviare sent send sending
	hombre hombres joven man men
	era eras eran eres soy
	que cual`.split(/\s+/),
);

const KILL = new Set(["mato", "mate", "matar", "mataron", "matara", "matarlo", "matarle", "matandolo", "mata", "matan"]);

const ALIAS: Record<string, string> = {
	saul: "shaul",
	killed: "mat",
	kill: "mat",
	kills: "mat",
	killing: "mat",
	slew: "mat",
	slain: "mat",
	slay: "mat",
	goliath: "goliat",
	where: "donde",
	whence: "donde",
	from: "donde",
	king: "rey",
	kings: "rey",
	immersed: "sumerj",
	immerse: "sumerj",
	immersing: "sumerj",
	baptized: "sumerj",
	baptize: "sumerj",
	baptised: "sumerj",
	jonah: "yonah",
	jonas: "yonah",
	ionah: "yonah",
	yonah: "yonah",
	city: "ciudad",
	cities: "ciudad",
	nineveh: "nineveh",
	nineve: "nineveh",
	ninive: "nineveh",
};

type Book = (typeof books)[number];

interface VerseRow {
	footnotes?: { word: string; explanation: string }[];
	bookId: string;
	chapter: number;
	verse: number;
	text: string;
	tokens: string[];
}

interface ChapterBucket {
	bookId: string;
	chapter: number;
	verses: VerseRow[];
}

interface Corpus {
	verses: VerseRow[];
	chapters: ChapterBucket[];
	df: Map<string, number>;
	byRef: Map<string, VerseRow>;
	books: Book[];
}

const fileSchema = z.object({
	chapters: z.array(z.object({
		chapter: z.number().optional(),
		number: z.number().optional(),
		verses: z.array(z.object({
			verse: z.number(),
			tth: z.string(),
			footnotes: z.array(z.object({ word: z.string(), explanation: z.string() })).optional().catch(undefined),
		})),
	})),
});

let corpus: Corpus | null = null;

function fold(text: string): string {
	return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

function stem(word: string): string {
	const aliased = Object.hasOwn(ALIAS, word) ? ALIAS[word]! : word;
	if (aliased === "mat" || KILL.has(aliased)) return "mat";
	if (aliased.startsWith("amalek")) return "amalek";
	if (aliased.startsWith("goliat")) return "goliat";
	if (aliased.startsWith("sumerj") || aliased.startsWith("sumerg")) return "sumerj";
	if (aliased.startsWith("iojan")) return "iojanan";
	if (aliased.startsWith("yonah") || aliased.startsWith("ionah") || aliased.startsWith("jonah") || aliased.startsWith("jonas")) return "yonah";
	if (aliased.startsWith("shaul")) return "shaul";
	if (aliased.startsWith("pelisht") || aliased.startsWith("filiste")) return "pelisht";
	if (aliased === "reyes") return "rey";
	return aliased;
}

function tokensOf(text: string): string[] {
	const words = fold(text).match(WORD) ?? [];
	const tokens: string[] = [];
	for (const word of words) {
		const token = stem(word);
		if (token.length < 3 || STOP.has(token)) continue;
		tokens.push(token);
	}
	return tokens;
}

function plainVerse(raw: string): string {
	return raw.replace(/<[^>]+>/g, " ").replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, " ").replace(/\s+/g, " ").trim();
}

function bookLabel(book: Book, locale: AnswerLocale): string {
	if (locale === "he") return book.hebrew_name;
	if (locale === "es") return book.tth?.spanish_name ?? book.ts2009?.spanish ?? book.spanish_name;
	return book.tth?.english_name ?? book.name;
}

function loadCorpus(): Corpus {
	if (corpus) return corpus;
	const dir = join(import.meta.dir, "../../../data/tth/json");
	const byCode = new Map<string, Book>();
	for (const book of books) {
		if (book.tth?.code) byCode.set(book.tth.code, book);
	}
	const verses: VerseRow[] = [];
	const chapters: ChapterBucket[] = [];
	const byRef = new Map<string, VerseRow>();
	if (existsSync(dir)) {
		for (const file of readdirSync(dir)) {
			if (!file.endsWith(".json")) continue;
			const book = byCode.get(file.slice(0, -".json".length));
			if (!book) continue;
			const parsed = fileSchema.safeParse(JSON.parse(readFileSync(join(dir, file), "utf8")));
			if (!parsed.success) continue;
			for (const chapter of parsed.data.chapters) {
				const chapterNo = chapter.chapter ?? chapter.number;
				if (!chapterNo) continue;
				const bucket: ChapterBucket = { bookId: book.id, chapter: chapterNo, verses: [] };
				for (const row of chapter.verses) {
					const text = plainVerse(row.tth);
					if (!text) continue;
					const verse: VerseRow = {
						bookId: book.id,
						chapter: chapterNo,
						verse: row.verse,
						footnotes: row.footnotes,
						text,
						tokens: tokensOf(text),
					};
					verses.push(verse);
					bucket.verses.push(verse);
					byRef.set(`${book.id}:${chapterNo}:${row.verse}`, verse);
				}
				if (bucket.verses.length > 0) chapters.push(bucket);
			}
		}
	}
	const df = new Map<string, number>();
	for (const verse of verses) {
		for (const token of new Set(verse.tokens)) df.set(token, (df.get(token) ?? 0) + 1);
	}
	corpus = { verses, chapters, df, byRef, books: [...books] };
	return corpus;
}

function idf(df: number, total: number): number {
	return Math.log((total + 1) / (df + 1)) + 1;
}

function bookOf(loaded: Corpus, bookId: string): Book | undefined {
	return loaded.books.find((book) => book.id === bookId);
}

function toEvidence(row: VerseRow, n: number, locale: AnswerLocale, loaded: Corpus): EvidenceItem | null {
	const book = bookOf(loaded, row.bookId);
	if (!book) return null;
	const title = `${bookLabel(book, locale)} ${row.chapter}:${row.verse}`;
	return {
		n,
		role: "passage",
		text: row.text,
		source: {
			kind: "scripture",
			sourceId: `scripture:${row.bookId}:${row.chapter}:${row.verse}`,
			title,
			url: `https://davar.bible/verse/${row.bookId}/${row.chapter}/${row.verse}`,
			attribution: SCRIPTURE_ATTRIBUTION.TTH,
			bookId: row.bookId,
			chapter: row.chapter,
			verse: row.verse,
		},
	};
}

function rareTokens(row: VerseRow, loaded: Corpus, query: ReadonlySet<string>): string[] {
	const seen = new Set<string>();
	const rare: string[] = [];
	for (const token of row.tokens) {
		if (query.has(token) || seen.has(token)) continue;
		seen.add(token);
		if ((loaded.df.get(token) ?? loaded.verses.length) <= RARE_DF) rare.push(token);
	}
	return rare;
}

export function searchVerses(question: string, locale: AnswerLocale): EvidenceItem[] {
	const loaded = loadCorpus();
	const queryTokens = [...new Set(tokensOf(question))];
	if (queryTokens.length < 2 || loaded.verses.length === 0) return [];
	const query = new Set(queryTokens);
	const total = loaded.verses.length;
	const weight = new Map(queryTokens.map((token) => [token, idf(loaded.df.get(token) ?? 0, total)]));

	let best: {
		bucket: ChapterBucket;
		score: number;
		rareHits: number;
		bestVerse: number;
		verseScore: Map<number, number>;
		present: Map<string, number[]>;
	} | null = null;

	for (const bucket of loaded.chapters) {
		const present = new Map<string, number[]>();
		const verseScore = new Map<number, number>();
		for (const row of bucket.verses) {
			let score = 0;
			const seen = new Set<string>();
			for (const token of row.tokens) {
				const tokenWeight = weight.get(token);
				if (tokenWeight === undefined || seen.has(token)) continue;
				seen.add(token);
				score += tokenWeight;
				const verses = present.get(token) ?? [];
				verses.push(row.verse);
				present.set(token, verses);
			}
			if (score > 0) verseScore.set(row.verse, score);
		}
		if (present.size < 2) continue;
		let score = 0;
		for (const token of present.keys()) score += weight.get(token) ?? 0;
		const covered = [...present.keys()];
		for (let i = 0; i < covered.length; i++) {
			for (let j = i + 1; j < covered.length; j++) {
				score += Math.min(weight.get(covered[i]!) ?? 0, weight.get(covered[j]!) ?? 0);
			}
		}
		const rarest = covered.reduce((left, right) => ((loaded.df.get(left) ?? total) <= (loaded.df.get(right) ?? total) ? left : right));
		const rareHits = present.get(rarest)?.length ?? 0;
		let bestVerse = 0;
		for (const value of verseScore.values()) if (value > bestVerse) bestVerse = value;
		const candidate = { bucket, score, rareHits, bestVerse, verseScore, present };
		if (!best || score > best.score) best = candidate;
		else if (score === best.score) {
			const named = rareHits >= 3 || best.rareHits >= 3;
			const better = named
				? rareHits > best.rareHits || (rareHits === best.rareHits && bestVerse > best.bestVerse)
				: bestVerse > best.bestVerse;
			if (better) best = candidate;
		}
	}
	if (!best) return [];

	const byNumber = new Map(best.bucket.verses.map((row) => [row.verse, row]));
	const picked = new Map<number, VerseRow>();
	let topVerse = 0;
	let topScore = 0;
	for (const [verseNo, verseScore] of best.verseScore) {
		if (verseScore > topScore) {
			topScore = verseScore;
			topVerse = verseNo;
		}
	}
	const top = byNumber.get(topVerse);
	if (top) picked.set(top.verse, top);
	const nameTokens = (row: VerseRow) => rareTokens(row, loaded, query)
		.filter((token) => (loaded.df.get(token) ?? 0) >= 2)
		.sort((left, right) => (loaded.df.get(left) ?? total) - (loaded.df.get(right) ?? total));
	const tokensByRarity = [...best.present.keys()].sort(
		(left, right) => (loaded.df.get(left) ?? total) - (loaded.df.get(right) ?? total),
	);
	for (const token of tokensByRarity.slice(0, 2)) {
		const named = (best.present.get(token) ?? [])
			.map((verseNo) => byNumber.get(verseNo))
			.filter((row): row is VerseRow => row !== undefined && nameTokens(row).length > 0)
			.sort((left, right) => (loaded.df.get(nameTokens(left)[0]!) ?? total) - (loaded.df.get(nameTokens(right)[0]!) ?? total));
		for (const row of named.slice(0, 2)) picked.set(row.verse, row);
	}
	for (const token of tokensByRarity) {
		if (picked.size >= MAX_VERSES - 2) break;
		const ranked = [...(best.present.get(token) ?? [])].sort(
			(left, right) => (best.verseScore.get(right) ?? 0) - (best.verseScore.get(left) ?? 0),
		);
		const row = byNumber.get(ranked[0] ?? -1);
		if (row) picked.set(row.verse, row);
	}
	for (const seed of [...picked.values()]) {
		if (picked.size >= MAX_VERSES) break;
		for (const name of nameTokens(seed)) {
			const sibling = best.bucket.verses
				.filter((row) => !picked.has(row.verse) && row.tokens.includes(name) && Math.abs(row.verse - seed.verse) <= NEIGHBOR)
				.sort((left, right) => Math.abs(left.verse - seed.verse) - Math.abs(right.verse - seed.verse))[0];
			if (!sibling) continue;
			picked.set(sibling.verse, sibling);
			break;
		}
	}

	return [...picked.values()]
		.sort((left, right) => left.verse - right.verse)
		.slice(0, MAX_VERSES)
		.map((row, index) => toEvidence(row, index + 1, locale, loaded))
		.filter((item): item is EvidenceItem => item !== null);
}

const NOTE_BOOKS: Record<string, string> = {
	leviticus: "vayikra",
	isaiah: "yeshayahu",
	jeremiah: "yirmeyahu",
	habakkuk: "habakuk",
	ecclesiastes: "qohelet",
};

function noteBook(book: Book): string {
	const label = book.section === "besorah" ? book.spanish_name : book.hebrew_transliteration;
	return NOTE_BOOKS[book.id] ?? fold(label).replaceAll(" ", "_");
}

const bookNames = new Map<string, Book>();
for (const book of books) {
	for (const label of [
		book.tth?.english_name,
		book.tth?.spanish_name,
		book.tth?.tth_name,
		book.hebrew_transliteration,
		book.hebrew_transliteration.replaceAll("y", "i"),
		book.hebrew_name,
		book.spanish_name,
		book.name,
		noteBook(book).replaceAll("_", " "),
	]) {
		if (!label) continue;
		const name = fold(label);
		bookNames.set(name, book);
		bookNames.set(name.replace(/^(.+?)\s?([1-3])$/, "$2 $1"), book);
	}
}

const aliases = [...bookNames.keys()].sort((a, b) => b.length - a.length).map(RegExp.escape);
const bookMention = new RegExp(`(?<![\\p{L}\\p{N}])(${aliases.join("|")})(?![\\p{L}\\p{N}])`, "gu");

export function speakerBooks(question: string): Set<string> {
	const speakers = new Set<string>();
	const text = fold(question);
	for (const match of text.matchAll(passage)) {
		const before = text.slice(0, match.index);
		const speaker = before.match(/(?:\b(?:dice|dijo|ensena|explica) (\p{L}+) en |\b(\p{L}+) (?:says?|said|teaches|taught) in )$/u);
		if (!speaker) continue;
		const book = bookNames.get(speaker[1] ?? speaker[2]!);
		if (book) speakers.add(noteBook(book));
	}
	for (const { book } of namedChapters(question)) speakers.delete(book);
	return speakers;
}

export function unnumberedBooks(question: string): Set<string> {
	const books = new Set([...fold(question).matchAll(bookMention)].map(([, name]) => noteBook(bookNames.get(name!)!)));
	for (const { book } of namedChapters(question)) books.delete(book);
	return books;
}

export const passage = new RegExp(
	`(?<![\\p{L}\\p{N}])(${aliases.join("|")})\\s+(\\d{1,3})(?:\\s*:\\s*(\\d{1,3})(?:\\s*[-‐‑–—]\\s*(\\d+))?)?(?!\\d)`,
	"gu",
);

function namedPassages(question: string) {
	return [...fold(question).matchAll(passage)].map(([, name, chapter, first, last]) => ({
		book: bookNames.get(name!)!,
		chapter: Number(chapter),
		first: Number(first),
		last: Number(last ?? first),
	}));
}

export function namedChapters(question: string) {
	return namedPassages(question).map(({ book, chapter }) => ({ book: noteBook(book), chapter }));
}

const remoteBooks = new Map<string, Promise<z.infer<typeof fileSchema>>>();

function cachedBook(url: string) {
	const cached = remoteBooks.get(url);
	if (cached) return cached;
	const pending = fetch(url, { signal: AbortSignal.timeout(3000) }).then(async (response) => {
		if (!response.ok) throw new Error("Verse text unavailable");
		return fileSchema.parse(await response.json());
	}).catch((error) => {
		remoteBooks.delete(url);
		throw error;
	});
	remoteBooks.set(url, pending);
	return pending;
}

export async function loadReferencedChapters(question: string) {
	const refs = namedPassages(question).filter(({ first }) => first > 0).slice(0, MAX_VERSES);
	if (!refs.length) return;
	const { byRef } = loadCorpus();
	await Promise.allSettled(refs.map(async ({ book, chapter, first }) => {
		if (byRef.has(`${book.id}:${chapter}:${first}`)) return;
		if (!book.tth?.code) return;
		const data = await cachedBook(`https://davar.bible/data/tth/${book.tth.code}.json`);
		const result = data.chapters.find((entry) => (entry.chapter ?? entry.number) === chapter);
		if (!result) return;
		for (const row of result.verses) {
			const text = plainVerse(row.tth);
			if (text) byRef.set(`${book.id}:${chapter}:${row.verse}`, {
				bookId: book.id, chapter, verse: row.verse, footnotes: row.footnotes, text, tokens: tokensOf(text),
			});
		}
	}));
}

export function referencedVerses(question: string, locale: AnswerLocale): EvidenceItem[] {
	const refs = namedPassages(question).filter(({ first }) => first > 0);
	if (!refs.length) return [];
	const loaded = loadCorpus();
	const items = new Map<string, EvidenceItem>();
	const words = new Set(fold(question).match(WORD));
	for (let offset = 0; offset < MAX_VERSES; offset++) {
		for (const { book, chapter, first, last } of refs) {
			if (first + offset > last) continue;
			const key = `${book.id}:${chapter}:${first + offset}`;
			if (items.has(key)) continue;
			const row = loaded.byRef.get(key);
			if (!row) continue;
			const item = toEvidence(row, items.size + 1, locale, loaded);
			if (!item) continue;
			const notes = row.footnotes?.filter(({ word }) => words.has(fold(word)) && !STOP.has(fold(word)));
			if (notes?.length) item.footnotes = notes.map(({ word, explanation }) => `${word}: ${plainVerse(explanation)}`).join("\n");
			items.set(key, item);
			if (items.size === MAX_VERSES) return [...items.values()];
		}
	}
	return [...items.values()];
}

export function versesForQuestion(
	question: string,
	locale: AnswerLocale,
	kind: "definition" | "objection" | "general" | "narrative",
): EvidenceItem[] {
	const named = referencedVerses(question, locale);
	if (named.length || kind !== "narrative") return named;
	return searchVerses(question, locale);
}

export function inventedReferences(answer: string, evidence: string): string[] {
	const blob = fold(evidence);
	const missing = new Set<string>();
	for (const match of answer.matchAll(REFERENCE)) {
		const ref = match[1]!.replace(/\s+/g, " ").trim();
		if (!blob.includes(fold(ref))) missing.add(ref);
	}
	return [...missing];
}
