import { classifyQuestion, normalizeText } from "../commentaryText.js";
import { passage } from "../verseSearch.js";

export const stopwords = new Set(
	("que significa sginifica significado cual quien quienes es los las un una en de del por como " +
		"el la lo le les unos unas al con para su sus se son ser mas pero ya tu mi me te yo entre sobre dice cuando donde " +
		"and or an for on as at be was were this that with from by which whom whose why when where about between says " +
		"what does it do did mean means meaning who is are the of in to how " +
		"מה מהו מהי פרוש פירוש המשמעות של זה מי איך").split(" "),
);

const singular = ["ben", "bar"];
const plural = ["bene", "benei", "bnei", "b nei"];
const divine = ["elohim", "eloha"];

function spellings(names: string[]) {
	return names.flatMap((name) =>
		divine.flatMap((root) => [name + " " + root, name + " ha " + root, name + " ha" + root, name.replace(" ", "") + "ha" + root]),
	);
}

const prefixes = ["ha", "ve", "be", "le"];
const roots = [...divine, "adam", "kodesh", "torah", "israel", "shem", "mashiaj", "shalom"];
const titles = [
	...prefixes.flatMap((prefix) => roots.map((root) => [prefix + " " + root, prefix + root])),
	["בן האלהים", "בן האלוהים", ...spellings(singular)],
	["בני האלהים", "בני האלוהים", ...spellings(plural)],
	["בן האדם", "ben haadam", "ben ha adam", "benhaadam", "ben adam", "bar enash", "son of man", "hijo del hombre"],
];

const variants = new Map<string, string[]>();
for (const family of [...titles, singular, plural, divine]) {
	for (const spelling of family) variants.set(spelling, family);
}

const longest = Math.max(...Array.from(variants.keys(), (phrase) => phrase.split(" ").length));

export function requestedName(question: string) {
	return normalizeText(question).match(/\b(?:significa el nombre|significado del nombre|meaning of the name|does the name) ([a-z]+)\b/)?.[1];
}

export function lexicalDefinition(text: string, name: string) {
	const cells = text.split("|").map((cell) => cell.replace(/[*_]/g, "").trim());
	const index = cells.findIndex((cell) => normalizeText(cell) === name);
	const meaning = cells[index + 1];
	if (index < 1 || !meaning || meaning.length > 160) return;
	return `${cells[index]}: ${meaning.replace(/^Nombre:\s*/i, "")}`;
}

export function definitionRoots(question: string): string[] {
	if (classifyQuestion(question) !== "definition") return [];
	const words = normalizeText(question).split(" ");
	while (words.length && !variants.has(words.join(" ")) && stopwords.has(words[0]!)) words.shift();
	const forms = variants.get(words.join(" ")) ?? (words.length === 1 ? words : []);
	return [...new Set(forms.map((form) => form.split(" ")[0]!))];
}

export function ftsQuery(query: string): string {
	const terms = new Set<string>();
	const normalized = query.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
	for (const part of normalized.match(/"[^"]+"|[^"]+/g) ?? []) {
		const text = part.startsWith('"') ? part : part.replace(passage, (_, book, chapter, verse) => {
			terms.add(`"${book} ${chapter}"`);
			if (verse) terms.add(`"${book} ${chapter} ${verse}"`);
			return " ";
		});
		const words = text.match(/\d+:\d+|[\p{L}\p{N}]+/gu)?.map((word) => word.replace(":", " ")) ?? [];
		if (part.startsWith('"')) {
			const phrase = words.join(" ");
			if (phrase) for (const form of variants.get(phrase) ?? [phrase]) terms.add(`"${form}"`);
			continue;
		}
		for (let i = 0; i < words.length; i++) {
			const word = words[i]!;
			let size = Math.min(longest, words.length - i);
			while (size > 1 && !variants.has(words.slice(i, i + size).join(" "))) size--;
			const family = variants.get(words.slice(i, i + size).join(" "));
			if (family) {
				for (const form of family) terms.add(`"${form}"`);
				i += size - 1;
				continue;
			}
			if (stopwords.has(word)) continue;
			const next = words[i + 1];
			if (word === "ha" && next) {
				terms.add(`"ha ${next}"`);
				terms.add(`"ha${next}"`);
				i++;
			} else if (/^\p{L}{5,}$/u.test(word)) {
				const prefix = word.length >= 7 ? word.slice(0, -1) : word;
				terms.add(`"${prefix}"*`);
			} else if (word.length > 1) {
				terms.add(`"${word}"`);
			}
		}
	}
	return [...terms].join(" OR ");
}
