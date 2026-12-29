import { interlinearLabels } from "./interlinearLabels";
import {
	contextualSense,
	withWordOccurrence,
	type WordEntry,
} from "./wordEntry";
import {
	dictionaryGloss,
	isLongDefinition,
	isMatchingSense,
	orderedSenses,
} from "./wordSenses";

const MAX_VISIBLE_SENSES = 8;
const MAX_VISIBLE_DETAIL_LENGTH = 600;

export function visibleSenses<T>(senses: readonly T[], expanded: boolean) {
	return expanded ? senses : senses.slice(0, MAX_VISIBLE_SENSES);
}

export function visibleDetail(text: string, expanded: boolean) {
	if (expanded || text.length <= MAX_VISIBLE_DETAIL_LENGTH) return text;
	return (
		text.slice(0, MAX_VISIBLE_DETAIL_LENGTH - 1).replace(/\s+\S*$/, "") + "…"
	);
}

function interlinearSenses(word: WordEntry) {
	const { primaryGloss: primary, contextual } = word;
	const key = (term: string) =>
		term
			.trim()
			.normalize("NFC")
			.toLowerCase()
			.replace(/[.,;:]+$/, "");
	const senses = contextual?.matchedSenseId
		? word.senses.filter(
				(sense) =>
					sense.id === contextual.matchedSenseId ||
					key(sense.gloss) !== key(contextual.gloss),
			)
		: word.senses;
	if (!primary || primary.source === "morphology") return senses;
	const terms = new Set(
		word.senses.flatMap(({ gloss }) => gloss.split(/[,;]/).map(key)),
	);
	if (primary.text.split(/[,;]/).every((term) => terms.has(key(term))))
		return senses;
	return [
		{
			id: "primary",
			gloss: primary.text,
			source: primary.source,
			kind: "lexical" as const,
		},
		...senses,
	];
}

export function wordEntryPreview(
	entry: WordEntry | undefined,
	occurrence: Parameters<typeof withWordOccurrence>[1],
	dictionary: string[],
	expanded: boolean,
	readingMode: "interlinear" | "normal" = "normal",
) {
	const word = entry && withWordOccurrence(entry, occurrence);
	const interlinear = readingMode === "interlinear";
	const verseGloss =
		occurrence.language === "es"
			? occurrence.contextual?.replace(/^./u, (initial) =>
					initial.toUpperCase(),
				)
			: occurrence.contextual;
	const items = word && interlinear ? interlinearSenses(word) : word?.senses;
	const matchedId =
		word?.contextual?.matchedSenseId ??
		(interlinear && items && occurrence.contextual
			? contextualSense(items, occurrence.contextual, occurrence.language)
					.matchedSenseId
			: undefined);
	const definitions = items
		? items.map((sense) => sense.gloss)
		: orderedSenses(
				dictionary,
				interlinear ? undefined : occurrence.contextual,
			);
	const allSenses = word
		? definitions
		: definitions.filter((text) => !isLongDefinition(text));
	const matched = items
		? items.findIndex((sense) => sense.id === matchedId)
		: allSenses.findIndex((text) =>
				isMatchingSense(text, occurrence.contextual),
			);
	return {
		word,
		labels: interlinearLabels(occurrence.language, word?.fallbackFrom),
		properName: occurrence.morph?.includes("Np") ?? false,
		remaining: Math.max(0, allSenses.length - MAX_VISIBLE_SENSES),
		senses: visibleSenses(allSenses, expanded),
		hasMoreSenses: allSenses.length > MAX_VISIBLE_SENSES,
		matched,
		gloss: interlinear
			? verseGloss
			: (occurrence.contextual ??
				(word ? word.primaryGloss?.text : dictionaryGloss(dictionary))),
		longDefinitions: word ? [] : definitions.filter(isLongDefinition),
		morphology: word?.morph?.label,
	};
}
