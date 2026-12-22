import books from "./books.json";

function fold(text: string) {
	return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC");
}

const names = new Map([["vayikra", "leviticus"], ["salmo", "psalms"], ["psalm", "psalms"]]);
const numbered = new Map<string, string>();
for (const book of books) {
	const labels = [
		book.name, book.spanish_name, book.hebrew_name, book.hebrew_transliteration,
		book.ts2009.anglicized.replaceAll("_", " "), book.tth?.tth_name,
		book.tth?.english_name, book.tth?.spanish_name,
	];
	for (const label of labels) {
		if (!label) continue;
		const name = fold(label);
		const base = name.replace(/^\d\s*|\s*\d$/g, "");
		if (name === base) names.set(name, book.id);
		if (/\d$/.test(book.id)) {
			numbered.set(base.replace(/ (alef|bet|gimel)$/, ""), book.id.slice(0, -1));
		}
	}
}

const aliases = [...new Set([...names.keys(), ...numbered.keys()])]
	.sort((a, b) => b.length - a.length)
	.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
	.join("|");
const reference = new RegExp(
	String.raw`(?<![\p{L}\p{N}])(?:(\d+)\s*)?(${aliases})(?!\p{L})(\s*\d+)?` +
	String.raw`(?:\s+(?:en el )?(?:capitulo )?(\d+))?(?:(?:\s*:\s*|,?\s+versiculo\s+)(\d+)(?:\s*[-–—]\s*(\d+))?)?(?![\p{L}\p{N}])`,
	"gu",
);

export function questionReferences(text: string) {
	const original = text.normalize("NFC");
	const result = [];
	for (const match of fold(original).matchAll(reference)) {
		const [, prefix, alias, first, second, verse, end] = match;
		if (!alias) continue;
		const stem = numbered.get(alias);
		const plain = names.get(alias);
		const suffix = stem && !prefix && (!plain || second) ? first : undefined;
		const ordinal = stem && (prefix || suffix?.trim());
		const chapter = suffix ? second : first ?? second;
		const book = ordinal ? books.find((item) => item.id === stem + ordinal)?.id ?? null : plain;
		if (book === undefined || (book && !chapter)) continue;
		const offset = match.index + match[0].indexOf(alias);
		const start = prefix && stem ? match.index : offset;
		const stop = offset + alias.length + (suffix?.length ?? 0);
		result.push({
			name: original.slice(start, stop),
			book,
			chapter: chapter ? Number(chapter) : undefined,
			verse: verse ? Number(verse) : undefined,
			end: end ? Number(end) : undefined,
		});
	}
	return result;
}
