import books from "./books.json";
import { QUOTES } from "./commentaryText.js";

const names = new Map([
	["Yahushua", "Yeshúa"],
	["Jacob", "Yaakov"],
	["Abraham", "Avraham"],
	["Tehilam", "Tehilim"],
	["Psalm", "Tehilim"],
	["Salmo", "Tehilim"],
	["Yehová", "יהוה"],
	["Jehová", "יהוה"],
	["Yahveh", "יהוה"],
	["YHVH", "יהוה"],
	["YHWH", "יהוה"],
]);

const corpusNames = new Map([
	["leviticus", "Vayikrá"],
	["hebrews", "Ivrim"],
	["isaiah", "Yeshayahu"],
	["jeremiah", "Yirmeyahu"],
]);

const transliterated = new Set([
	"genesis", "exodus", "numbers", "deuteronomy", "joshua", "psalms", "proverbs", "ezra", "james",
	"judges", "jonah", "nahum", "joel",
]);

function numbered(title: string) {
	return title.replace(/^(.+?) ?(\d)$/, "$2 $1");
}

for (const book of books) {
	const spanish = numbered(book.dict?.es ?? book.spanish_name);
	const name = corpusNames.get(book.id) ?? (transliterated.has(book.id) ? book.hebrew_transliteration : spanish);
	if (book.id !== "leviticus") names.set(book.hebrew_transliteration, name);
	names.set(numbered(book.dict?.en ?? book.name), name);
	names.set(spanish, name);
}

const referenceNames = new Map([...names].map(([alias, name]) => [alias.toLowerCase(), name]));
const referenceBook = /(?<!\p{L})\p{Ll}\p{L}*(?=\s+\d+:\d+)/gu;
const vocabulary = new RegExp(`(?<![\\p{L}\\p{M}\\d])(?:${[...names.keys()].sort((a, b) => b.length - a.length).join("|")})(?![\\p{L}\\p{M}\\d])`, "gu");
const protectedSpan = new RegExp(`${QUOTES.source}|‘[^’]+’|(?<!\\p{L})'[^']+'|\\[(?!\\d+\\])[^\\]]*\\]`, "gu");
const hebrewWord = /[א-ת][א-ת\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]*/gu;

function similar(left: string, right: string): boolean {
	if (Math.abs(left.length - right.length) === 1) {
		const [long, short] = left.length > right.length ? [left, right] : [right, left];
		const index = [...long].findIndex((char, i) => short[i] !== char);
		if (/\p{M}/u.test(long[index]!) && long.slice(index + 1) === short.slice(index)) return true;
		if (index < 0 || !/[א-ת]/u.test(long[index]!)) return false;
		left = long.slice(index).replace(/^([א-ת]\p{M}*?)\u05bc/u, "$1");
		right = short.slice(index);
	}
	if (left.length !== right.length) return false;
	let differences = 0;
	for (let i = 0; i < left.length; i++) {
		const a = left[i]!;
		const b = right[i]!;
		if (a === b) continue;
		if (++differences > 1) return false;
		if (/\p{M}/u.test(a) && /\p{M}/u.test(b)) continue;
		if (!["טת", "כק", "חכ", "אהע", "בו", "שס", "דר", "וי", "הח"].some(pair => pair.includes(a) && pair.includes(b))) return false;
	}
	return differences === 1;
}

export function normalizeVocabulary(text: string, evidence: string): string {
	const words = new Map<string, string>();
	for (const word of evidence.match(hebrewWord) ?? []) words.set(word.normalize(), word);

	function correct(word: string): string {
		const key = word.normalize();
		if (key === "יהוה" || words.has(key)) return word;
		let match: string | undefined;
		for (const [candidate, original] of words) {
			if (!similar(key, candidate)) continue;
			if (match) return word;
			match = original;
		}
		return match ?? word;
	}

	function prose(part: string): string {
		return part
			.replace(referenceBook, book => {
				const name = referenceNames.get(book);
				return name && name.toLowerCase() !== book ? name : book;
			})
			.replace(/\s+(?:de\s+)?PARASHOT(?:\s+\d{4})?\b/g, "")
			.replace(/\b([Tt])arjeta\b/g, (_, initial) => initial === "T" ? "Nota" : "nota")
			.replace(/(según la )carta(?=,)/gi, "$1nota")
			.replace(/\b([Cc]arta)(?=\s+(?:(?:indica|dice|señala|explica|menciona|afirma|describe|enseña|muestra|recoge)\b|\[\d+\]))/gu, (_, word) => /^C/.test(word) ? "Nota" : "nota")
			.replace(vocabulary, name => names.get(name)!)
			.replace(/(?<![\p{L}\p{M}]|[Uu]n |[Oo]tro |[Ff]also )Dios(?![\p{L}\p{M}]| de (?!Israel\b|Avraham\b|Yaakov\b|Isaac\b)| falso\b| ajeno\b)/gu, "Elohim")
			.replace(/(?<![א-ת\p{M}])\p{M}+(?=[א-ת])/gu, "")
			.replace(hebrewWord, correct);
	}

	let output = "";
	let start = 0;
	for (const match of text.matchAll(protectedSpan)) {
		const span = match[0];
		output += prose(text.slice(start, match.index)) + (span.startsWith("[") ? span :
			span.replace(referenceBook, book => referenceNames.get(book) ?? book));
		start = match.index + match[0].length;
	}
	return output + prose(text.slice(start));
}
