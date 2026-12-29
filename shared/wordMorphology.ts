type Language = "en" | "es" | "fr" | "he";
const column = { en: 0, es: 1, fr: 2, he: 3 };
type Label = [string, string, string, string];
type Codes = Record<string, Label>;

const parts: Codes = {
	N: ["Noun", "Sustantivo", "Nom", "שם עצם"],
	Np: ["Proper name", "Nombre propio", "Nom propre", "שם פרטי"],
	V: ["Verb", "Verbo", "Verbe", "פועל"],
	A: ["Adjective", "Adjetivo", "Adjectif", "שם תואר"],
	T: ["Article", "Artículo", "Article", "תווית יידוע"],
	C: ["Conjunction", "Conjunción", "Conjonction", "מילת חיבור"],
	R: ["Preposition", "Preposición", "Préposition", "מילת יחס"],
	D: ["Adverb", "Adverbio", "Adverbe", "תואר הפועל"],
};
const person: Codes = {
	"1": ["first person", "1ª persona", "1re personne", "גוף ראשון"],
	"2": ["second person", "2ª persona", "2e personne", "גוף שני"],
	"3": ["third person", "3ª persona", "3e personne", "גוף שלישי"],
};
const gender: Codes = {
	m: ["masculine", "masculino", "masculin", "זכר"],
	f: ["feminine", "femenino", "féminin", "נקבה"],
	n: ["neuter", "neutro", "neutre", "סתמי"],
	b: ["both genders", "ambos géneros", "deux genres", "שני המינים"],
	c: ["common", "común", "commun", "משותף"],
};
const number: Codes = {
	s: ["singular", "singular", "singulier", "יחיד"],
	p: ["plural", "plural", "pluriel", "רבים"],
	d: ["dual", "dual", "duel", "זוגי"],
};
const state: Codes = {
	a: ["absolute", "absoluto", "absolu", "נפרד"],
	c: ["construct", "constructo", "construit", "נסמך"],
	d: ["determined", "determinado", "déterminé", "מיודע"],
};
const grammaticalCase: Codes = {
	N: ["nominative", "nominativo", "nominatif", "נומינטיב"],
	A: ["accusative", "acusativo", "accusatif", "אקוזטיב"],
	D: ["dative", "dativo", "datif", "דטיב"],
	G: ["genitive", "genitivo", "génitif", "גניטיב"],
	V: ["vocative", "vocativo", "vocatif", "ווקטיב"],
};
const perfect: Label = ["perfect", "perfecto", "parfait", "עבר"];
const imperfect: Label = ["imperfect", "imperfecto", "imparfait", "עתיד"];
const imperative: Label = ["imperative", "imperativo", "impératif", "ציווי"];
const hebrewAspect: Codes = {
	p: perfect,
	q: [
		"sequential perfect",
		"perfecto consecutivo",
		"parfait consécutif",
		"עבר מהופך",
	],
	i: imperfect,
	w: [
		"sequential imperfect",
		"imperfecto consecutivo",
		"imparfait consécutif",
		"עתיד מהופך",
	],
	v: imperative,
	j: ["jussive", "yusivo", "jussif", "יוסיב"],
	h: ["cohortative", "cohortativo", "cohortatif", "קוהורטטיב"],
};
const greekTense: Codes = {
	P: ["present", "presente", "présent", "הווה"],
	I: ["imperfect", "imperfecto", "imparfait", "עבר מתמשך"],
	F: ["future", "futuro", "futur", "עתיד"],
	A: ["aorist", "aoristo", "aoriste", "אאוריסט"],
	R: perfect,
	L: ["pluperfect", "pluscuamperfecto", "plus-que-parfait", "עבר מוקדם"],
};
const voice: Codes = {
	A: ["active", "activo", "actif", "פעיל"],
	M: ["middle", "medio", "moyen", "אמצעי"],
	P: ["passive", "pasivo", "passif", "סביל"],
};
const mood: Codes = {
	I: ["indicative", "indicativo", "indicatif", "חיווי"],
	S: ["subjunctive", "subjuntivo", "subjonctif", "תילוי"],
	M: imperative,
	O: ["optative", "optativo", "optatif", "משאלה"],
};
const stems: Record<string, Record<string, string>> = {
	H: {
		q: "qal",
		N: "niphal",
		p: "piel",
		P: "pual",
		h: "hiphil",
		H: "hophal",
		t: "hithpael",
	},
	A: { q: "peal", p: "pael", a: "aphel", h: "haphel", t: "hithpeel" },
};

function semiticSegment(code: string, language: Language, script: string) {
	const label = (row: Label) => row[column[language]];
	if (/^(C|R|D|Td|Np)$/.test(code))
		return label(parts[code === "Td" ? "T" : code]);
	const [part, subtype, form, p, g, n] = code;
	if (/^(Nc|Aa)[mfb][spd][acd]$/.test(code))
		return [parts[part], gender[form], number[p], state[g]]
			.map(label)
			.join(", ");
	const stem = stems[script][subtype];
	if (stem && /^V.[pqiwvjh][123][mfc][sp]$/.test(code))
		return [
			label(parts.V),
			stem,
			label(hebrewAspect[form]),
			[person[p], gender[g], number[n]].map(label).join(" "),
		].join(", ");
}

export function morphologyLabel(
	code: string,
	language: Language,
): string | undefined {
	const label = (row: Label) => row[column[language]];
	if (/^[HA][^-]/.test(code)) {
		const segments = code
			.slice(1)
			.split("/")
			.map((segment) => semiticSegment(segment, language, code[0]));
		return segments.every(Boolean) ? segments.join(" · ") : undefined;
	}
	if (/^[NAT]-[NADGV][SP][MFN]$/.test(code))
		return [
			parts[code[0]],
			grammaticalCase[code[2]],
			number[code[3].toLowerCase()],
			gender[code[4].toLowerCase()],
		]
			.map(label)
			.join(", ");
	if (/^V-[PIFARL][AMP][ISMO]-[123][SP]$/.test(code))
		return [
			parts.V,
			greekTense[code[2]],
			voice[code[3]],
			mood[code[4]],
			person[code[6]],
			number[code[7].toLowerCase()],
		]
			.map(label)
			.join(", ");
}

const connectors: Codes = {
	"from the same as": [
		"From the same as",
		"Del mismo origen que",
		"De la même origine que",
		"מאותו מקור כמו",
	],
	from: ["From", "De", "De", "מן"],
	"a primitive root": [
		"A primitive root",
		"Raíz primitiva",
		"Racine primitive",
		"שורש ראשוני",
	],
	"corresponding to": [
		"Corresponding to",
		"Correspondiente a",
		"Correspondant à",
		"מקביל ל",
	],
	"related:": ["Related:", "Relacionado:", "Apparenté :", "קשור:"],
	"from:": ["From:", "De:", "Issu de :", "מקור:"],
	"root:": ["Root:", "Raíz:", "Racine :", "שורש:"],
};
export function localizeDerivation(text: string, language: Language) {
	if (language === "en") return text;
	return text.replace(
		/\b(?:(?:related|from|root):|(?:from the same as|from|a primitive root|corresponding to)\b)/gi,
		(match) => connectors[match.toLowerCase()][column[language]],
	);
}
