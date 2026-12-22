import { normalizeQuote, QUOTES, stripMarkers } from "./commentaryText.js";
import type { EvidenceItem } from "./knowledge/index.js";
import { referenceExists } from "./referenceExists.js";
import { questionReferences } from "./questionReferences.js";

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

export function correctVerseWording(text: string, question: string, items: readonly EvidenceItem[]) {
	const requestedRefs = questionReferences(question);
	let context = requestedRefs;
	return text.split(/((?<=[.!?])\s+|\n+)/).map((sentence) => {
		const named = questionReferences(sentence.replace(/[‐‑]/g, "-"));
		if (named.length) context = named;
		if (named.some(({ book, chapter, verse, end }) => book && chapter && verse && !referenceExists(book, chapter, verse, end))) {
			const requested = requestedRefs.flatMap((ref) => matchingVerse(ref, items) ?? []);
			if (requested.length) return requested.map((verse) => `${verse.title}: «${stripMarkers(verse.text)}» [${verse.n}]`).join(" ");
		}
		const claim = sentence.match(/\b(?:dice|dijo|promete|afirma|conserva|reproduce|vierte|traduce|says?|said|promises?|dit|promet)\s+(.+)/iu);
		const quotes = [...sentence.matchAll(QUOTES)];
		const refs = named.filter((ref) => ref.verse && !ref.end);
		if (!refs.length && claim && (named.length || quotes.length)) {
			const words = " " + normalizeQuote(sentence) + " ";
			const candidates = context.length === 1 ? context : context.filter(({ name }) => words.includes(" " + normalizeQuote(name) + " "));
			if (candidates.length !== 1) return sentence;
			const ref = candidates[0]!;
			for (const { source } of items) {
				if (source.kind !== "scripture" || source.bookId !== ref.book || source.chapter !== ref.chapter) continue;
				if (ref.verse && (source.verse < ref.verse || source.verse > (ref.end ?? ref.verse))) continue;
				refs.push({ ...ref, verse: source.verse, end: undefined });
			}
			if (!ref.verse && refs.length > 1) return sentence;
		}
		if (!refs.length) return sentence;
		const verses = refs.map((ref) => matchingVerse(ref, items)).filter((verse) => verse !== undefined);
		if (verses.length !== refs.length) return sentence;
		const wording = verses.map((verse) => " " + normalizeQuote(verse.text) + " ");
		const mismatch = quotes.some(([, a, b, c]) => {
			const quote = normalizeQuote(a ?? b ?? c!);
			return quote.includes(" ") && !wording.some((line) => line.includes(" " + quote + " "));
		});
		const unquoted = claim && !quotes.length ? normalizeQuote(stripMarkers(claim[1]!)) : "";
		if (!mismatch && (!unquoted || verses.length > 1 || wording[0]!.includes(" " + unquoted + " "))) return sentence;
		return verses.map((verse) => `${verse.title}: «${stripMarkers(verse.text)}» [${verse.n}]`).join(" ");
	}).join("");
}
