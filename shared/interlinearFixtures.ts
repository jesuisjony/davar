import { buildWordEntry } from "./wordEntry";

type Fixture = {
	strong: string;
	language?: "es" | "fr" | "en";
	lemma: string;
	surface?: string;
	transliteration: string;
	morph: string;
	contextual?: string;
	gloss: string;
	definitions?: string[];
	expected: string[];
	highlighted?: string;
	excluded?: string[];
};

export function fixture({
	strong,
	language = "es",
	lemma,
	surface = lemma,
	transliteration,
	morph,
	contextual,
	gloss,
	definitions = [],
	expected,
	highlighted,
	excluded,
}: Fixture) {
	const asset = {
		strong_number: strong,
		hebrew: lemma,
		translit_es: transliteration,
		translit_en: transliteration,
		occurrences_count: 1,
		gloss: { [language]: gloss },
		definitions: definitions.map((text) => ({
			source: "bdb",
			[`text_${language}`]: text,
		})),
	};
	const entry = buildWordEntry({
		language,
		surface,
		transliteration,
		morph,
		contextual,
		asset,
	});
	return { asset, language, entry, expected, highlighted, excluded };
}

const beginning = {
	strong: "H7225",
	lemma: "רֵאשִׁית",
	surface: "בְּרֵאשִׁית",
	transliteration: "bereshit",
	morph: "HR/Ncfsa",
};
const word = {
	strong: "G3056",
	lemma: "λόγος",
	transliteration: "logos",
	morph: "N-NSM",
};

export const interlinearFixtures = [
	fixture({
		...beginning,
		contextual: "En el principio",
		gloss: "jefe",
		definitions: ["principio", "primero"],
		expected: ["Jefe", "Principio", "Primero"],
		highlighted: "Principio",
	}),
	fixture({
		strong: "H1254",
		lemma: "בָּרָא",
		transliteration: "bara",
		morph: "HVqp3ms",
		contextual: "Creó",
		gloss: "formar",
		definitions: ["crear", "creó"],
		expected: ["Formar", "Crear"],
		highlighted: "Crear",
	}),
	fixture({
		strong: "H430",
		lemma: "אֱלֹהִים",
		transliteration: "elohim",
		morph: "HNcmpa",
		gloss: "Dios",
		definitions: [
			"dios",
			"juez",
			"poderoso",
			"señor",
			"autoridad",
			"ángel",
			"gobernante",
			"divinidad",
			"magistrado",
		],
		expected: [
			"Dios",
			"Juez",
			"Poderoso",
			"Señor",
			"Autoridad",
			"Ángel",
			"Gobernante",
			"Divinidad",
		],
		excluded: ["Magistrado"],
	}),
	fixture({
		strong: "H1732",
		lemma: "דָּוִד",
		surface: "לְדָוִד",
		transliteration: "David",
		morph: "HR/Np",
		contextual: "De David",
		gloss: "David",
		definitions: ["olla", "jarra", "caldera", "cesta"],
		expected: ["David"],
		excluded: ["Olla", "Jarra", "Caldera", "Cesta"],
	}),
	fixture({
		strong: "H7462",
		lemma: "רָעָה",
		surface: "רֹעִי",
		transliteration: "roi",
		morph: "HVqrmsa",
		gloss: "ser un amigo especial",
		definitions: ["pastorear, cuidar, pacer"],
		expected: ["Ser un amigo especial", "Pastorear, cuidar, pacer"],
	}),
	fixture({
		strong: "H8310",
		lemma: "שַׂרְסְכִים",
		transliteration: "Sarsequim",
		morph: "HNp",
		gloss: "Sarsequim",
		expected: ["Sarsequim"],
		excluded: ["Definición no disponible"],
	}),
	fixture({
		...word,
		gloss: "palabra",
		definitions: ["discurso", "Detalle extenso de prueba ".repeat(120)],
		expected: ["Palabra", "Discurso"],
		excluded: ["Detalle extenso"],
	}),
	fixture({
		strong: "G1510",
		contextual: "Era",
		highlighted: "Ser",
		lemma: "εἰμί",
		surface: "ἦν",
		transliteration: "en",
		morph: "V-IAI-3S",
		gloss: "ser",
		definitions: ["estar", "to be"],
		expected: ["Ser", "Estar"],
		excluded: ["To be"],
	}),
	fixture({
		strong: "G6063",
		contextual: "Sabemos",
		highlighted: "Saber",
		lemma: "οἶδα",
		surface: "οἴδαμεν",
		transliteration: "oidamen",
		morph: "V-RAI-1P",
		gloss: "saber",
		definitions: ["conocer"],
		expected: ["Saber", "Conocer"],
	}),
	fixture({
		strong: "G3004G",
		contextual: "Dice",
		highlighted: "Decir",
		lemma: "λέγω",
		transliteration: "lego",
		morph: "V-PAI-1S",
		gloss: "decir",
		expected: ["Decir"],
	}),
	fixture({
		strong: "H4430",
		contextual: "Oh rey",
		highlighted: "Rey",
		lemma: "מֶלֶךְ",
		transliteration: "melekh",
		morph: "ANcmsa",
		gloss: "rey",
		expected: ["Rey"],
	}),
	fixture({
		...beginning,
		language: "fr",
		gloss: "commencement",
		definitions: ["origine"],
		expected: ["Commencement", "Origine"],
	}),
	fixture({
		...word,
		language: "en",
		gloss: "word",
		definitions: ["speech"],
		expected: ["Word", "Speech"],
	}),
];
