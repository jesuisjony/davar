import { normalizeVocabulary } from "./answerVocabulary.js";
import { correctAttribution, relatedPassages } from "./attribution.js";
import { questionReferences } from "./questionReferences.js";
import { referenceExists } from "./referenceExists.js";
import { sha256Hex } from "../lib/crypto.js";
import type { CommentaryReference } from "./context.js";
import { lexicalDefinition, requestedName, stopwords } from "./knowledge/query.js";
import { CHANNELS } from "./knowledge/corpus.js";
import type { EvidenceItem, KnowledgeIndex } from "./knowledge/index.js";
import {
	ANSWER_LIMIT_WORDS,
	answerEvidenceText,
	answerSystem,
	classifyQuestion,
	coverageResponse,
	correctionTurn,
	detectLanguage,
	dropEditorial,
	normalizeText,
	normalizeQuote,
	QUOTES,
	parseRewrite,
	REWRITE_SYSTEM,
	stripMarkers,
	termVariants,
	wordLimit,
	type AnswerDefect,
	type AnswerLocale,
	type QuestionKind,
} from "./commentaryText.js";
import { inventedReferences, loadReferencedChapters, namedChapters, versesForQuestion } from "./verseSearch.js";

export interface ChatTurn {
	role: "user" | "assistant";
	content: string;
}

export interface CompletionCall {
	purpose: "rewrite" | "answer";
	system: string;
	messages: ChatTurn[];
	json: boolean;
}

export type Complete = (call: CompletionCall) => Promise<string>;

export interface AnswerRequest {
	question: string;
	locale: AnswerLocale;
	reference: CommentaryReference | null;
	history: readonly ChatTurn[];
}

export interface Citation {
	kind: "article" | "transcript" | "scripture";
	source_id: string;
	source_url: string;
	title: string;
	revision: string;
	attribution: string;
	section_labels?: string[];
	channel?: string;
	start_seconds?: number;
	excerpt: string;
}

const HARD_DEFECTS: ReadonlySet<AnswerDefect> = new Set(["no_citations", "bad_marker", "invented_reference", "wrong_language"]);

export interface AnswerCheck {
	text: string;
	defects: AnswerDefect[];
	words: number;
	sentences: number;
	uncitedSentences: number;
	badMarkers: number;
	variants: string[];
}

export interface AnswerTrace {
	questionKind: QuestionKind;
	evidence: Array<{ source_id: string; anchor: string; sha256: string }>;
	attempts: AnswerCheck[];
	chosen: AnswerCheck | null;
	prompt: { system: string; messages: ChatTurn[] };
}

export type AnswerOutcome =
	| { kind: "no_evidence"; text: string }
	| { kind: "answered"; text: string; citations: Citation[]; trace: AnswerTrace }
	| { kind: "rejected"; trace: AnswerTrace };

function hardFailure(check: AnswerCheck): boolean {
	return check.defects.some((defect) => HARD_DEFECTS.has(defect));
}

function normalizeAnchors(text: string) {
	return text
		.replace(/\[(\d+)\p{Pd}#(?:[1-3][ _])?[\p{L}\p{M}’'-]+_\d+_\d+(?:[-‐‑–—,]+\d+)*\](?!\()/gu, "[$1]")
		.replace(/\[(#[^\]\n]+_\d+_\d+(?:[-–]\d+)?)\](?!\()/g, "$1")
		.replace(/#((?:[1-3][ _]?)?[\p{L}\p{M}’'-]+)[\p{White_Space}_]+(\d+)/gu, (_, book: string, chapter: string) => book.replace("_", " ") + " " + chapter)
		.replace(/(\p{L}+\s+\d+)_(\d+)/gu, "$1:$2")
		.replace(/(\p{L}+)[^\S\n]+(\d+)[^\S\n]+(\d+(?:[-‐‑–—]\d+)?)(?![\d:])/gu, (span, book: string, chapter: string, range: string) => {
			if (!questionReferences(`${book} ${chapter}`)[0]?.book) return span;
			return `${book[0]!.toUpperCase()}${book.slice(1)} ${chapter}:${range}`;
		});
}

function normalizeMarkers(raw: string, locale: AnswerLocale): string {
	return raw
		.replace(/(\[#(?:[\p{L}\d _’-]+)_\d+_\d+\])(?=【\d+】)/gu, "$1 ")
		.replace(/\([AVT]\s+(\d+)\)/g, "[$1]")
		.trim()
		.replace(/^```\w*\n?|\n?```$/g, "")
		.replace(/\[\s*#(\d+)\s*\]/g, "[$1]")
		.replace(/[ \t]*\[\s*\]/g, "")
		.replace(/[ \t]*【\s*】/g, "")
		.replace(/【(\d+)[^】]*】/g, "[$1]")
		.replace(/\[(\d+)†[^\]]*\]/g, "[$1]")
		.replace(/\(CARD\s*(\d+)\)/g, "[$1]")
		.replace(/\[\s*(\[\d+\])\s*\]/g, "$1")
		.replace(/\[V\s+\d+:\d+\](?=\[\d+\])/g, "")
		.replace(/\b(?:CARD|[ATV])\s*(?=\[\d+\])/g, "")
		.replace(/\bCARD\b/g, { en: "note", es: "nota", he: "הערה", fr: "note" }[locale])
		.replace(/[ \t]*\(\s*\p{Pd}{2,}\s*\)/gu, "")
		.replace(/\(\s*\p{Pd}{2,}\s*(?=\[\d+\])/gu, "(")
		.replace(/\[(\d+)\s*[-–]\s*(\d+)\]/g, (match, from: string, to: string) => {
			const [a, b] = [Number(from), Number(to)];
			return b > a && b - a < 10 ? Array.from({ length: b - a + 1 }, (_, i) => `[${a + i}]`).join("") : match;
		})
		.replace(/\[(\d+(?:\s*,\s*\d+)+)\]/g, (_, list: string) =>
			list
				.split(",")
				.map((n) => `[${n.trim()}]`)
				.join(""),
		)
		.replace(/\(\s*((?:\[\d+\]\s*)+)\)/g, (_, group: string) => group.replace(/\s+/g, ""))
		.replace(/([.!?])[ \t]*((?:\[\d+\])+)/g, " $2$1")
		.split("\n")
		.filter((line) => !/^[-*•]$/.test(stripMarkers(line).trim()))
		.join("\n")
		.trim();
}

const MISSING_EVIDENCE = [
	/\bno se (?:dispone de (?:la )?evidencia|citan?\b)/i,
	/no (?:hay|tenemos|se (?:encuentra|ofrece|proporciona)) (?:\w+ ){0,2}evidencia|falta (?:la )?evidencia/i,
	/(?:evidencia|material|pasajes?|fuentes?|textos?)[^.!?]{0,60}\bno (?:contiene|aborda|incluye|explica|menciona|describe|indica|permite|ofrece|aporta|cubre|define|presenta|muestra|establece)/i,
	/no (?:direct |relevant |supporting )?evidence|(?:evidence|sources?|passages?)[^.!?]{0,60}(?:missing|lacking|insufficient|does not|do not|doesn't|don't)/i,
	/aucune preuve|(?:preuves?|sources?|passages?) [^.!?]{0,40}ne [^.!?]*pas/i,
	/אין (?:ראיה|עדות|מידע|הוכחה)/,
];

function reportsMissingEvidence(text: string): boolean {
	return MISSING_EVIDENCE.some((pattern) => pattern.test(text));
}

const BARE_DENIAL = /^(?:no|non)[.,]?$/i;
const ABSENT_VERSE = [
	/no está presente en la evidencia|no hay ninguno de los pasajes citados que\b/i,
	/(?:is not|isn['’]t) (?:present )?in the evidence|none of the cited passages\b/i,
	/does(?: not|n['’]t) appear in any (?:verse|passage)|\bno chapter [^.!?]{0,60}(?:indicates|says|mentions)\b/i,
	/n['’]est pas (?:présente? )?dans les preuves|aucun des passages cités\b|aucun chapitre [^.!?]{0,60}(?:indique|dit|mentionne)\b/i,
	/ningún (?:capítulo|versículo|pasaje)[^.!?]{0,60} (?:indica|dice|afirma|menciona)\b/i,
	/materiales citados[^.!?]*sin mencionar\b/i,
	/no (?:hay|existe|aparece|se encuentra) (?:[\p{L}]+ ){0,2}(?:versículo|pasaje|referencia)|(?:versículo|pasaje|referencia)[^.!?]{0,60}no (?:existe|aparece|se encuentra)/iu,
	/\bno (?:such )?(?:verse|passage|reference)\b|(?:verse|passage|reference)[^.!?]{0,60}(?:does not|doesn't) exist/i,
	/aucun (?:verset|passage)|(?:verset|passage|référence)[^.!?]{0,60}n['’]existe pas/i,
	/אין (?:כזה )?פסוק|פסוק[^.!?]{0,60}אינו קיים/,
];

function reportsGap(sentence: string): boolean {
	return reportsMissingEvidence(sentence) || ABSENT_VERSE.some((pattern) => pattern.test(sentence));
}

function contrastingClaim(sentence: string): boolean {
	if (/^(?:pero|but|mais|אבל)\s+/i.test(sentence)) return true;
	return /(?<!\bno )\b(?:dice|afirma|enseña|sostiene|significa)\b|\b(?:says|asserts|teaches|maintains|means)\b|(?<!\bne )\b(?:dit|affirme|enseigne|soutient|signifie)\b/i.test(sentence);
}

function uncitedDenial(check: AnswerCheck, scope: "only" | "with-context"): boolean {
	if (check.defects.length !== 1 || check.defects[0] !== "no_citations") return false;
	const sentences = check.text.split(/(?<=[.!?;])\s+|\n+|,?\s+(?=(?:pero|but|mais|אבל)\s+)/i);
	if (scope === "with-context") {
		if (BARE_DENIAL.test(check.text)) return true;
		const context = sentences.filter((sentence) => !reportsGap(sentence));
		return context.length < sentences.length && !context.some(contrastingClaim);
	}
	return sentences.every((sentence) => BARE_DENIAL.test(sentence) || reportsGap(sentence));
}

function highlightedEvidence(question: string, items: readonly EvidenceItem[]): string {
	const terms = new Set(normalizeText(question).split(" ").filter((word) => word.length > 1 && !stopwords.has(word)));
	const matches = items.map(({ n, source, text, role }) => {
		const words = new Set(normalizeText(source.title + " " + text).split(" "));
		const score = [...terms].filter((term) => words.has(term)).length;
		const priority = source.kind === "scripture" ? 2 : role === "card" ? 1 : 0;
		return { n, source, text, score, priority };
	}).filter(({ score }) => score > 0);
	return matches.sort((a, b) => b.priority - a.priority || b.score - a.score)
		.slice(0, 3)
		.map(({ n, source, text }) => `[${n}] ${source.title}\n${text.slice(0, 500)}`)
		.join("\n");
}

export function checkAnswer(
	raw: string,
	evidenceCount: number,
	locale: AnswerLocale,
	limit = ANSWER_LIMIT_WORDS,
	evidence = "",
): AnswerCheck {
	const cleaned = raw
		.replace(/^[\s\S]*<\|start\|>assistant<\|channel\|>final<\|message\|>/, "")
		.replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
		.replace(/([ \t]*)\[\s*(?:CARD|[VAT])\s*(\d+)\s*\]/gi, (_, space, n) => Number(n) <= evidenceCount ? `${space}[${n}]` : "")
		.replace(/[ \t]*\[[^\d\]\n]+\](?!\()/g, "");
	const prose = locale === "es" ? cleaned
		.replace(/\*\*(?:In context|Conclusion):\*\*[ \t]*/gi, "")
		.replace(/\b([Dd])el CARD\b/g, "$1e la nota")
		.replace(/\bEl mismo CARD\b/g, "La misma nota")
		.replace(/\bel mismo CARD\b/g, "la misma nota")
		.replace(/\bEl CARD\b/g, "La nota")
		.replace(/\bel CARD\b/g, "la nota") : cleaned;
	const text = dropEditorial(normalizeAnchors(normalizeMarkers(prose, locale)))
		.split(/((?<=[.!?])\s+|\n+)/)
		.map((sentence) => reportsMissingEvidence(sentence) ? stripMarkers(sentence) : sentence)
		.join("");
	const markers = [...text.matchAll(/\[(\d+)\]/g)].map((match) => Number(match[1]));
	const badMarkers = markers.filter((n) => n < 1 || n > evidenceCount).length;
	const words = stripMarkers(text).split(/\s+/).filter(Boolean).length;
	const sentences = text
		.replace(/\*\*/g, "")
		.split(/(?<=[.!?])\s+|\n+/)
		.map((sentence) => sentence.trim())
		.filter((sentence) => sentence.split(/\s+/).length >= 5 && !/:$/.test(sentence));
	const language = detectLanguage(text.replace(QUOTES, " ").trim() || text);
	const defects: AnswerDefect[] = [];
	if (markers.length === 0) defects.push("no_citations");
	if (badMarkers > 0) defects.push("bad_marker");
	if (language !== "unknown" && language !== locale) defects.push("wrong_language");
	if (words > limit) defects.push("too_long");
	if (termVariants(text).length > 0) defects.push("term_spelling");
	if (evidence && inventedReferences(text, evidence).length > 0) defects.push("invented_reference");
	return {
		text,
		defects,
		words,
		sentences: sentences.length,
		uncitedSentences: sentences.filter((sentence) => !/\[\d+\]/.test(sentence)).length,
		badMarkers,
		variants: termVariants(text),
	};
}

function anchor(item: EvidenceItem): string {
	if (item.source.kind === "transcript") return `moment:${item.source.startSeconds}`;
	if (item.source.kind === "scripture") return `verse:${item.source.chapter}:${item.source.verse}`;
	return item.role === "card" ? "card" : `section:${item.source.section ?? ""}`;
}

const EXCERPT_LIMIT = 320;

function excerptOf(text: string): string {
	const flat = text.replace(/^#+\s*/gm, "").replace(/\s+/g, " ").trim();
	if (flat.length <= EXCERPT_LIMIT) return flat;
	const cut = flat.slice(0, EXCERPT_LIMIT);
	return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), EXCERPT_LIMIT / 2))}…`;
}

type AnswerEvidence = EvidenceItem & { citationText?: string };

function evidenceText(item: EvidenceItem) {
	return item.footnotes ? `${item.text}\nTTH (nota): ${item.footnotes}` : item.text;
}

function citationFor(item: AnswerEvidence, revision: string): Citation {
	const { source } = item;
	const excerpt = excerptOf(item.citationText ?? evidenceText(item));
	if (source.kind === "transcript") {
		return {
			kind: "transcript",
			source_id: source.sourceId,
			source_url: source.url,
			title: source.title,
			revision,
			attribution: source.attribution,
			channel: CHANNELS[source.channel].name,
			start_seconds: source.startSeconds,
			excerpt,
		};
	}
	if (source.kind === "scripture") {
		return {
			kind: "scripture",
			source_id: source.sourceId,
			source_url: source.url,
			title: source.title,
			revision,
			attribution: source.attribution,
			excerpt,
		};
	}
	const cardLabels = (item.citationText ?? item.text).includes("\nConclusión:") ? ["Tesis", "Conclusión"] : ["Tesis"];
	const labels = item.role === "card" ? cardLabels : source.section ? [source.section] : undefined;
	return {
		kind: "article",
		source_id: source.sourceId,
		source_url: source.url,
		title: source.title,
		revision,
		attribution: source.attribution,
		...(labels ? { section_labels: labels } : {}),
		excerpt,
	};
}

export function citeAnswer(
	text: string,
	items: readonly AnswerEvidence[],
	revision: string,
): { text: string; citations: Citation[] } {
	const numbers = new Map<string, number>();
	const citations: Citation[] = [];
	const renumbered = normalizeAnchors(text).replace(/\[(\d+)\]/g, (_, n: string) => {
		const item = items[Number(n) - 1]!;
		const identity = `${item.source.sourceId}|${anchor(item)}`;
		let k = numbers.get(identity);
		if (k === undefined) {
			citations.push(citationFor(item, revision));
			k = citations.length;
			numbers.set(identity, k);
		}
		return `[${k}]`;
	});
	return { text: renumbered.replace(/(\[\d+\])(?:\s*\1)+/g, "$1"), citations };
}

function evidenceTrace(items: readonly EvidenceItem[]): Promise<AnswerTrace["evidence"]> {
	return Promise.all(
		items.map(async (item) => ({ source_id: item.source.sourceId, anchor: anchor(item), sha256: await sha256Hex(evidenceText(item)) })),
	);
}

function comparisonFocus(question: string, items: readonly EvidenceItem[]) {
	const chapters = namedChapters(question);
	if (chapters.length !== 2) return;
	const refs = questionReferences(question).filter((ref) => ref.chapter);
	for (const item of items) {
		const rows = [...item.text.matchAll(/\|\s*(#[\w-]+)\s*\|\s*([א-ת][א-ת\p{M}]+)/gu)];
		const [left, right] = chapters.map(({ book, chapter }, index) => {
			const prefix = `#${book}_${chapter}_`;
			const verse = refs[index]?.verse;
			const matches = rows.filter(([, tag]) => tag!.startsWith(prefix) && (!verse || parseInt(tag!.slice(prefix.length), 10) === verse));
			return matches.length === 1 ? matches[0] : undefined;
		});
		if (!left || !right || left[2] === right[2]) continue;
		return {
			prompt: `\nCompare the Hebrew expressions in ${left[1]} and ${right[1]} in [${item.n}]. Include both Hebrew expressions and explain each reason given in the article.`,
			contrast: [left, right].map((row) => {
				const label = normalizeAnchors(row[1]!);
				return `${label[0]!.toUpperCase()}${label.slice(1)} «${row[2]}»`;
			}).join(" · ") + ` [${item.n}].`,
			words: [left[2]!, right[2]!],
		};
	}
}

function evidenceBlock(items: readonly EvidenceItem[]): string {
	return items
		.map((item) => {
			const { source } = item;
			const tag = item.role === "card" ? "[CARD]" : source.kind === "transcript" ? "[T]" : source.kind === "scripture" ? "[V]" : "[A]";
			const heading = source.kind === "article" && source.section ? ` :: ${source.section}` : "";
			return `[${item.n}] ${tag} ${source.title}${heading}\n${evidenceText(item)}`;
		})
		.join("\n\n");
}

function referenceLine(reference: CommentaryReference | null): string {
	if (!reference?.book_id || !reference.chapter) return "";
	return `Reader is at: ${reference.book_id} ${reference.chapter}${reference.verse ? `:${reference.verse}` : ""}\n`;
}

function rewriteTurn(request: AnswerRequest): string {
	const previous = [...request.history].reverse().find((turn) => turn.role === "user");
	return previous ? `Previous question: ${previous.content}\nQuestion: ${request.question}` : request.question;
}

function prepare(items: readonly EvidenceItem[]): EvidenceItem[] {
	return items
		.map((item) => ({ ...item, text: answerEvidenceText(item.text) }))
		.filter((item) => item.text.length > 0);
}

function combineEvidence(kind: QuestionKind, notes: readonly EvidenceItem[], verses: readonly EvidenceItem[]): AnswerEvidence[] {
	const verseItems = verses.slice(0, 6);
	const noteItems = notes.slice(0, kind === "narrative" ? 3 : 9 - verseItems.length);
	const ordered = [...verseItems, ...noteItems];
	const items: AnswerEvidence[] = ordered.map((item, index) => ({ ...item, n: index + 1 }));
	for (const item of items) {
		if (items.length >= 9) break;
		if (!item.thesisMatched) continue;
		const [thesis, ...rest] = item.text.split("\n");
		if (!thesis?.startsWith("Tesis: ") || !rest.length) continue;
		item.citationText = item.text;
		item.text = rest.join("\n");
		items.push({ source: item.source, text: thesis.replace(/^Tesis: /, "# Tesis "), role: "passage", n: items.length + 1 });
	}
	return items;
}

function evidenceBlob(items: readonly EvidenceItem[]): string {
	return items.map((item) => `${item.source.title}\n${item.text}`).join("\n");
}

function referenceCorrection({ question, locale }: AnswerRequest): string | null {
	const errors: string[] = [];
	for (const { name, book, chapter, verse, end } of questionReferences(question)) {
		if (book && (chapter === undefined || referenceExists(book, chapter, verse, end))) continue;
		let ref = name;
		if (chapter !== undefined) ref += ` ${chapter}`;
		if (verse !== undefined) ref += `:${verse}`;
		if (end !== undefined) ref += `-${end}`;
		errors.push({
			es: `La referencia ${ref} no existe.`,
			en: `The reference ${ref} does not exist.`,
			fr: `La référence ${ref} n’existe pas.`,
			he: `מראה המקום ${ref} אינו קיים.`,
		}[locale]);
	}
	return errors.length ? errors.join(" ") : null;
}

export async function answer(
	request: AnswerRequest,
	io: { index: KnowledgeIndex | null; complete: Complete },
): Promise<AnswerOutcome> {
	const correction = referenceCorrection(request);
	if (correction) return { kind: "no_evidence", text: correction };
	const questionKind = classifyQuestion(request.question);
	const notes = io.index
		? prepare(
			io.index.evidence({
				question: request.question,
				queries: parseRewrite(
					await io.complete({
						purpose: "rewrite",
						system: REWRITE_SYSTEM,
						messages: [{ role: "user", content: rewriteTurn(request) }],
						json: true,
					}),
				),
				reference: request.reference,
			}),
		)
		: [];
	await loadReferencedChapters(request.question);
	const verses = prepare(versesForQuestion(request.question, request.locale, questionKind));
	const items = combineEvidence(questionKind, notes, verses);
	if (items.length === 0) return { kind: "no_evidence", text: coverageResponse(request.locale) };
	const limit = wordLimit(questionKind);
	const system = answerSystem(questionKind, request.locale);
	const grounded = questionKind === "narrative" ? evidenceBlob(items) : "";
	const comparison = comparisonFocus(request.question, items);
	const messages: ChatTurn[] = [
		...request.history.slice(-4).map((turn) => ({ role: turn.role, content: stripMarkers(turn.content) })),
		{
			role: "user",
			content: `${referenceLine(request.reference)}Question: ${request.question}${comparison?.prompt ?? ""}\n\nEvidence:\n${evidenceBlock(items)}`,
		},
	];
	const first = await io.complete({ purpose: "answer", system, messages, json: false });
	const passages = items.map((item) => ` ${normalizeQuote(evidenceText(item))} `);
	function review(raw: string): AnswerCheck {
		const check = checkAnswer(raw, items.length, request.locale, limit, grounded);
		if (uncitedDenial(check, "only")) {
			const related = relatedPassages(request.question, request.locale, items);
			return related && /\[\d+\]/.test(related) ? { ...checkAnswer(related, items.length, request.locale, limit), text: related } : check;
		}
		const attributed = correctAttribution(check.text, request.question, request.locale, items);
		if (attributed !== check.text) check.defects.push("wrong_attribution");
		check.text = attributed.replace(QUOTES, (span, a, b, c) => {
			const phrase = a ?? b ?? c;
			const quote = normalizeQuote(phrase);
			if (!quote.includes(" ") || passages.some((passage) => passage.includes(` ${quote} `))) return span;
			if (!check.defects.includes("unsupported_quote")) check.defects.push("unsupported_quote");
			return phrase;
		});
		return check;
	}
	const attempts = [review(first)];
	let prompt = { system, messages };
	const draft = attempts[0]!;
	const highlights = reportsMissingEvidence(draft.text) ? highlightedEvidence(request.question, items) : "";
	if (draft.defects.length > 0 || highlights) {
		const correction = draft.defects.length ? correctionTurn(draft.defects, request.locale, items.length, limit) : "Answer the original question again. Return only the revised answer without discussing your previous response.";
		const focus = highlights
			? `\nRecheck ${highlights}\nUse these quoted excerpts to answer every part they support with citations. If the question assumes a detail missing from a documented event, name the passage, state what it describes with a citation, then identify the unspecified detail. Report a gap only for the remaining part.`
			: "";
		const retry: ChatTurn[] = [
			...messages,
			{ role: "assistant", content: first },
			{ role: "user", content: correction + focus },
		];
		prompt = { system, messages: retry };
		attempts.push(review(await io.complete({ purpose: "answer", system, messages: retry, json: false })));
	}
	const prompts = [{ system, messages }, prompt];
	const cited = attempts.findLastIndex((check) => !hardFailure(check));
	const preferDraft = draft.defects.length === 1 && draft.defects[0] === "unsupported_quote"
		&& !reportsMissingEvidence(draft.text) && reportsMissingEvidence(attempts[1]!.text);
	const chosenIndex = preferDraft ? 0 : cited === -1 ? attempts.findLastIndex((check) => uncitedDenial(check, "with-context")) : cited;
	let chosen = attempts[chosenIndex];
	const name = requestedName(request.question);
	if (name && chosen && uncitedDenial(chosen, "only")) {
		for (const item of items) {
			if (item.source.kind !== "article" || item.source.section !== "Hoja léxica") continue;
			const entry = lexicalDefinition(item.text, name);
			if (!entry) continue;
			const definition = review(`${entry} [${item.n}].`);
			if (!hardFailure(definition)) {
				chosen = definition;
				break;
			}
		}
	}
	const trace: AnswerTrace = {
		questionKind,
		evidence: await evidenceTrace(items),
		attempts,
		chosen: chosen ?? null,
		prompt: prompts[chosenIndex === -1 ? attempts.length - 1 : chosenIndex]!,
	};
	if (!chosen) return { kind: "rejected", trace };
	const missingContrast = comparison && comparison.words.some((word) => !normalizeQuote(chosen.text).includes(normalizeQuote(word)));
	const draftText = comparison
		? chosen.text.replace(/(?<!\p{L})\p{Ll}\p{L}*\s+\d+:\d+/gu, (label) =>
			questionReferences(label)[0]?.book ? label[0]!.toUpperCase() + label.slice(1) : label)
		: chosen.text;
	const prose = missingContrast ? `${draftText}\n${comparison.contrast}` : draftText;
	const text = normalizeVocabulary(prose, evidenceBlob(items));
	return { kind: "answered", ...citeAnswer(text, items, io.index?.revision ?? "tth"), trace };
}

export async function simulatedAnswer(
	request: AnswerRequest,
	index: KnowledgeIndex | null,
	fixture: string,
): Promise<AnswerOutcome> {
	const correction = referenceCorrection(request);
	if (correction) return { kind: "no_evidence", text: correction };
	const questionKind = classifyQuestion(request.question);
	const notes = index?.evidence({ question: request.question, queries: [], reference: request.reference }) ?? [];
	const verses = versesForQuestion(request.question, request.locale, questionKind);
	const items = combineEvidence(questionKind, notes, verses);
	const text = [fixture, ...items.map((item) => `[${item.n}]`)].join(" ");
	return {
		kind: "answered",
		...citeAnswer(text, items, index?.revision ?? ""),
		trace: {
			questionKind,
			evidence: await evidenceTrace(items),
			attempts: [],
			chosen: null,
			prompt: { system: "", messages: [] },
		},
	};
}
