import { stripDefinitionControls } from "./definitionMeanings";

function senseKey(text: string) {
	return stripDefinitionControls(text)
		.normalize("NFC")
		.toLowerCase()
		.replace(/[’‘]/g, "'")
		.replace(/^[–—-]\s*|[.,;:]+$/g, "")
		.replace(/\s+/g, " ");
}

function senseTerms(text: string) {
	return text
		.split(/[,;]/)
		.map((part) =>
			senseKey(part).replace(/^(?:the|le|la|el|les|los|las) /, ""),
		);
}

export function isMatchingSense(sense: string, gloss?: string | null): boolean {
	if (!gloss) return false;
	const [key] = senseTerms(
		senseKey(gloss).replace(/^(?:in the|en el|au) /, ""),
	);
	return !!key && senseTerms(sense).includes(key);
}

export function dictionaryGloss(meanings: readonly string[]) {
	const first = meanings.find((text) => text.trim() && !isLongDefinition(text));
	if (!first) return;
	const [lead] = senseTerms(first);
	return meanings.reduce(
		(best, text) =>
			text.length < best.length &&
			!isLongDefinition(text) &&
			senseTerms(text)[0] === lead
				? text
				: best,
		first,
	);
}

export function orderedSenses(
	senses: readonly string[],
	gloss?: string | null,
	normalize: (text: string) => string = (text) => text,
) {
	const entries = senses.map((sense) => ({
		sense,
		terms: new Set(
			isLongDefinition(sense)
				? [senseKey(normalize(sense))]
				: senseTerms(normalize(sense)).filter(Boolean),
		),
	}));
	const matches: string[] = [];
	const others: string[] = [];
	for (const [index, { sense, terms }] of entries.entries()) {
		if (!terms.size) continue;
		const redundant = entries.some(
			(other, i) =>
				(other.terms.size > terms.size ||
					(i < index && other.terms.size === terms.size)) &&
				[...terms].every((term) => other.terms.has(term)),
		);
		if (redundant) continue;
		const group = isMatchingSense(sense, gloss) ? matches : others;
		group.push(stripDefinitionControls(sense));
	}
	return [...matches, ...others];
}

export function isLongDefinition(text: string) {
	return text.length > 90 || text.split(";").length > 2 || text.includes("\n");
}

const prefixTranslations: Record<string, Record<string, string[]>> = {
	fr: {
		Hb: [
			"dans",
			"à",
			"avec",
			"par",
			"parmi",
			"contre",
			"pendant",
			"à cause de",
		],
		Hc: ["et", "mais", "puis", "donc"],
		Hd: ["le", "la", "les"],
		Hk: ["comme", "selon", "environ", "quand"],
		Hl: ["à", "pour", "vers", "selon", "dans"],
		Hm: ["de", "depuis", "parmi", "à cause de"],
		Ht: ["marque du complément d’objet direct défini"],
	},
	he: {
		Hb: ["בתוך", "עם", "באמצעות", "בין", "נגד", "במשך", "בגלל"],
		Hc: ["וגם", "אבל", "ואז", "לכן"],
		Hd: ["ה״א הידיעה"],
		Hk: ["כמו", "לפי", "בערך", "כאשר"],
		Hl: ["אל", "עבור", "לכיוון", "לפי"],
		Hm: ["מן", "מתוך", "בגלל"],
		Ht: ["סימן למושא ישיר מיודע"],
	},
};

export function prefixMeanings(
	id: string,
	language: string,
	meanings?: Record<string, string[]>,
) {
	return (
		meanings?.[language] ??
		prefixTranslations[language]?.[id] ??
		meanings?.en ??
		meanings?.es ??
		[]
	);
}
