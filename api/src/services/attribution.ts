import { stopwords } from "./knowledge/query.js";
import { normalizeQuote, stripMarkers, type AnswerLocale } from "./commentaryText.js";
import type { EvidenceItem } from "./knowledge/index.js";
import { correctVerseWording } from "./verseWording.js";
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
		const matches = new Map<string, { line: string; n: number; score: number }>();
		for (const { text, n } of cited) {
			for (const sentence of stripMarkers(text).split(/(?<=[.!?])\s+|\n+/)) {
				const line = sentence.trim().replace(/^[-*•]\s+/, "").replace(/[*_]/g, "");
				if (/[#|]/.test(line) || line.length > 240 || line.split(/\s+/).length < 3) continue;
				const key = normalizeQuote(line);
				if (matches.has(key)) continue;
				const words = new Set(key.split(" "));
				const score = [...terms].filter((word) => words.has(word)).length;
				if (score > 0) matches.set(key, { line, n, score });
			}
		}
		const summary = [...matches.values()]
			.sort((a, b) => b.score - a.score)
			.slice(0, 3)
			.map(({ line, n }) => `${line} [${n}]`)
			.join(" ");
		return summary ? `${intro}: ${summary}` : intro.split(". ")[0] + ".";
	}
}

export function correctAttribution(text: string, question: string, locale: AnswerLocale, items: readonly EvidenceItem[]): string {
	const cited = citedItems(text, items);
	if (!cited.length) return text;
	const related = relatedPassages(question, locale, cited);
	if (related) return related;
	return correctVerseWording(text, question, items);
}
