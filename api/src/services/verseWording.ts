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
	const requestedRefs = questionReferences(question.replace(/[‐‑]/g, "-"));
	const quoted = new Set<string>();
	const spans = [...text.matchAll(QUOTES)];
	const sentences = [];
	let start = 0;
	for (const boundary of text.matchAll(/(?<=[.!?])\s+|\n+/g)) {
		if (spans.some((span) => span.index < boundary.index && boundary.index < span.index + span[0].length)) continue;
		sentences.push(text.slice(start, boundary.index));
		start = boundary.index;
	}
	sentences.push(text.slice(start));
	let context = requestedRefs;
	return sentences.map((sentence) => {
		function render(verses: { title: string; text: string; n: number }[]) {
			const lines = [];
			for (const verse of verses) {
				if (quoted.has(verse.title)) continue;
				quoted.add(verse.title);
				lines.push(`${verse.title}: «${stripMarkers(verse.text)}» [${verse.n}]`);
			}
			return lines.length ? sentence.match(/^\s*/)![0] + lines.join(" ") : "";
		}
		const named = questionReferences(sentence.replace(/[‐‑]/g, "-"));
		if (named.length) context = named;
		if (named.some(({ book, chapter, verse, end }) => book && chapter && verse && !referenceExists(book, chapter, verse, end))) {
			const requested = requestedRefs.flatMap((ref) => matchingVerse(ref, items) ?? []);
			if (requested.length) return render(requested);
		}
		const speech = sentence.match(/\b(?:registra|recoge|reproduce|records?)\b[^.!?¿¡:]*(:\s*.+|[¿¡].+)/iu);
		const claim = speech ?? sentence.match(/\b(?:dice|dijo|promete|afirma|conserva|reproduce|vierte|traduce|says?|said|promises?|dit|promet)\s+(.+)/iu);
		const quotes = [...sentence.matchAll(QUOTES)];
		const refs = named.flatMap((ref) => {
			if (!ref.verse) return [];
			if (!ref.end) return [ref];
			if (!quotes.length) return [];
			return items.flatMap(({ source }) => source.kind === "scripture" && source.bookId === ref.book &&
				source.chapter === ref.chapter && source.verse >= ref.verse! && source.verse <= ref.end!
				? [{ ...ref, verse: source.verse, end: undefined }] : []);
		});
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
		if (!refs.length) {
			for (const item of items) {
				if (item.source.kind === "scripture" && quotes.some(([span]) => normalizeQuote(span) === normalizeQuote(item.text))) quoted.add(item.source.title);
			}
			return sentence;
		}
		const verses = refs.map((ref) => matchingVerse(ref, items)).filter((verse) => verse !== undefined);
		if (verses.length !== refs.length) return sentence;
		const wording = verses.map((verse) => " " + normalizeQuote(verse.text) + " ");
		const shared = /\b(?:literalmente|mismas palabras|identical wording|same words|verbatim)\b/i.test(sentence);
		const mismatch = quotes.some(([, a, b, c]) => {
			const quote = normalizeQuote(a ?? b ?? c!);
			const matches = (line: string) => line.includes(" " + quote + " ");
			return quote.includes(" ") && !(shared ? wording.every(matches) : wording.some(matches));
		});
		const unquoted = claim && !quotes.length ? normalizeQuote(stripMarkers(claim[1]!)) : "";
		if (!mismatch && (!unquoted || (!speech && verses.length > 1) || wording.some((line) => line.includes(" " + unquoted + " ")))) {
			for (const verse of verses) {
				if (quotes.some(([span]) => normalizeQuote(span) === normalizeQuote(verse.text))) quoted.add(verse.title);
			}
			return sentence;
		}
		return render(verses);
	}).join("").trim();
}
