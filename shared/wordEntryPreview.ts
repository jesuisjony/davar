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

import { withWordOccurrence, type WordEntry } from "./wordEntry";
import {
	dictionaryGloss,
	isLongDefinition,
	isMatchingSense,
	orderedSenses,
} from "./wordSenses";

export function wordEntryPreview(
	entry: WordEntry | undefined,
	occurrence: Parameters<typeof withWordOccurrence>[1],
	dictionary: string[],
	expanded: boolean,
) {
	const word = entry && withWordOccurrence(entry, occurrence);
	const definitions = word
		? word.senses.map((sense) => sense.gloss)
		: orderedSenses(dictionary, occurrence.contextual);
	const allSenses = word
		? definitions
		: definitions.filter((text) => !isLongDefinition(text));
	const matched = word
		? word.senses.findIndex(
				(sense) => sense.id === word.contextual?.matchedSenseId,
			)
		: allSenses.findIndex((text) =>
				isMatchingSense(text, occurrence.contextual),
			);
	return {
		senses: visibleSenses(allSenses, expanded),
		hasMoreSenses: allSenses.length > MAX_VISIBLE_SENSES,
		matched,
		gloss:
			occurrence.contextual ??
			(word ? word.primaryGloss?.text : dictionaryGloss(dictionary)),
		longDefinitions: word ? [] : definitions.filter(isLongDefinition),
		morphology: word?.morph?.label,
	};
}
