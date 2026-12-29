import { formatDefinitionMeaningForDisplay } from "./definitionMeanings";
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
	const interlinear = readingMode === "interlinear";
	const word =
		entry &&
		withWordOccurrence(
			entry,
			interlinear ? occurrence : { ...occurrence, contextual: undefined },
		);
	const verseGloss =
		occurrence.language === "es"
			? occurrence.contextual?.replace(/^./u, (initial) =>
					initial.toUpperCase(),
				)
			: occurrence.contextual;
	const primary = word ? word.primaryGloss?.text : dictionaryGloss(dictionary);
	const items =
		interlinear && word
			? interlinearSenses(word)
			: word?.senses
					.slice()
					.sort((a, b) => (a.bdbOrder ?? Infinity) - (b.bdbOrder ?? Infinity));
	const matchedId =
		word?.contextual?.matchedSenseId ??
		(interlinear && items && occurrence.contextual
			? contextualSense(items, occurrence.contextual, occurrence.language)
					.matchedSenseId
			: undefined);
	const definitions = items
		? items.map((sense) => sense.gloss)
		: orderedSenses(dictionary);
	const short = word
		? definitions
		: definitions.filter((text) => !isLongDefinition(text));
	const terms = primary
		?.split(/[,;]/)
		.map((term) => formatDefinitionMeaningForDisplay(term.trim()));
	const gloss =
		terms && terms.length > 1 && terms.every((term) => short.includes(term))
			? terms[0]
			: primary && formatDefinitionMeaningForDisplay(primary);
	const allSenses = interlinear
		? short
		: short.filter(
				(text) =>
					formatDefinitionMeaningForDisplay(text).toLowerCase() !==
					gloss?.toLowerCase(),
			);
	const matched = !interlinear
		? -1
		: items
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
		gloss: interlinear ? verseGloss : gloss,
		longDefinitions: word ? [] : definitions.filter(isLongDefinition),
		morphology: word?.morph?.label,
	};
}
