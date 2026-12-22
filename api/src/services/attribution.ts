import { stopwords } from "./knowledge/query.js";
import { normalizeQuote, QUOTES, stripMarkers, type AnswerLocale } from "./commentaryText.js";
import type { EvidenceItem } from "./knowledge/index.js";
import { referenceExists } from "./referenceExists.js";
import { questionReferences } from "./questionReferences.js";
import { namedChapters, unnumberedBooks } from "./verseSearch.js";

function citedItems(text: string, items: readonly EvidenceItem[]) {
	const markers = new Set([...text.matchAll(/\[(\d+)\]/g)].map((match) => Number(match[1])));
	return items.filter((item) => markers.has(item.n));
}

function mentionsBook(text: string, book: string) {
	return unnumberedBooks(text).has(book) || namedChapters(text).some((ref) => ref.book === book);
}

export function relatedPassages(question: string, locale: AnswerLocale, cited: readonly EvidenceItem[]) {
	const subject = question.match(/(?:qué (?:enseña|dice) (?:el )?libro de|what does (?:the )?book of|(?:enseigne|dit) le livre de|ספר)\s+([\p{L}\p{M}]+)/iu);
	if (!subject || (/^what/i.test(subject[0]) && !/\b(?:teach|say)\b/i.test(question))) return;
	for (const book of unnumberedBooks(subject[1]!)) {
		if (cited.some(({ source, text }) => mentionsBook([source.title, source.sourceId.replaceAll("_", " "), text].join("\n"), book))) continue;
		const name = subject[1]!;
		const intro = {
			es: `Las fuentes citadas no cubren ${name}. Pasajes relacionados`,
			en: `The cited sources do not cover ${name}. Related passages`,
			fr: `Les sources citées ne couvrent pas ${name}. Passages connexes`,
			he: `המקורות המצוטטים אינם עוסקים ב${name}. קטעים קשורים`,
		}[locale];
		const topic = normalizeQuote(question.slice(subject.index! + subject[0].length));
		const terms = new Set(topic.split(" ").filter((word) => word.length >= 3 && !stopwords.has(word) && !["teach", "say"].includes(word)));
		let best: { line: string; n: number; score: number } | undefined;
		for (const { text, n } of cited) {
			for (const sentence of stripMarkers(text).split(/(?<=[.!?])\s+|\n+/)) {
				const line = sentence.trim().replace(/^[-*•]\s+/, "").replace(/[*_]/g, "");
				if (/[#|]/.test(line) || line.length > 240 || line.split(/\s+/).length < 3) continue;
				const words = new Set(normalizeQuote(line).split(" "));
				const score = [...terms].filter((word) => words.has(word)).length;
				if (score > (best?.score ?? 0)) best = { line, n, score };
			}
		}
		return best ? `${intro}: ${best.line} [${best.n}]` : intro.split(". ")[0] + ".";
	}
}

function matchingVerse(ref: ReturnType<typeof questionReferences>[number], items: readonly EvidenceItem[]) {
	const scripture = items.find(({ source }) => source.kind === "scripture" && source.bookId === ref.book &&
		source.chapter === ref.chapter && source.verse === ref.verse);
	if (scripture) return { title: scripture.source.title, text: scripture.text, n: scripture.n };
	for (const item of items) {
		for (const match of item.text.matchAll(/^((?:[1-3] )?[\p{L} ]+ \d+:\d+)\s*[:–—-]?\s+(.+)/gmu)) {
			const [label] = questionReferences(match[1]!);
			if (label && label.book === ref.book && label.chapter === ref.chapter && label.verse === ref.verse) {
				return { title: match[1]!, text: match[2]!, n: item.n };
			}
		}
	}
}

export function correctAttribution(text: string, question: string, locale: AnswerLocale, items: readonly EvidenceItem[]): string {
	const cited = citedItems(text, items);
	if (!cited.length) return text;
	const related = relatedPassages(question, locale, cited);
	if (related) return related;
	return text.split(/((?<=[.!?])\s+|\n+)/).map((sentence) => {
		const named = questionReferences(sentence.replace(/[‐‑]/g, "-"));
		if (named.some(({ book, chapter, verse, end }) => book && chapter && verse && !referenceExists(book, chapter, verse, end))) {
			const requested = questionReferences(question).flatMap((ref) => matchingVerse(ref, items) ?? []);
			if (requested.length) return requested.map((verse) => `${verse.title}: ${stripMarkers(verse.text)} [${verse.n}]`).join(" ");
		}
		const refs = named.filter((ref) => ref.verse && !ref.end);
		if (!refs.length) return sentence;
		const verses = refs.map((ref) => matchingVerse(ref, items)).filter((verse) => verse !== undefined);
		if (verses.length !== refs.length) return sentence;
		const wording = verses.map((verse) => " " + normalizeQuote(verse.text) + " ");
		const quotes = [...sentence.matchAll(QUOTES)];
		const mismatch = quotes.some(([, a, b, c]) => {
			const quote = normalizeQuote(a ?? b ?? c!);
			return quote.includes(" ") && !wording.some((line) => line.includes(" " + quote + " "));
		});
		const claim = sentence.match(/\b(?:dice|dijo|promete|afirma|says?|said|promises?|dit|promet)\s+(.+)/iu);
		if (!mismatch && (!claim || quotes.length || verses.length > 1 || wording[0]!.includes(" " + normalizeQuote(stripMarkers(claim[1]!)) + " "))) return sentence;
		return verses.map((verse) => `${verse.title}: ${stripMarkers(verse.text)} [${verse.n}]`).join(" ");
	}).join("");
}
