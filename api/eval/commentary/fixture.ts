import questions from "./questions.json";
import recorded from "./rewrites.json";

export const revision = "8a570a23414ff3bea0d566f291e6c9dbb8f415c9";
const john = "shaul:content/besorah/juan_conceptos_deidad";
const benei = john + "#Benei Elohim (בני האלהים)";
const ben = [john + "#Ben HaElohim / Bar Elohim (בן האלהים)", benei];
const son = [john + "#Bar Enash / Ben HaAdam (בן האדם)", "shaul:content/temas/ben_hijo_titulos_mesias#Hoja léxica"];
const aba = ["shaul:content/temas/elohim_aba#Qué significa Aba", john + "#Abba (Aba)"];
const torah = "shaul:content/temas/abolicion_de_la_tora_sentencia_pecado_y_plenitud_del_mesias";
const matthew = torah + "#Mateo: cumplir no significa deshacer";

type Locale = "es" | "en" | "he";

function replay(id: string, expected: string[]) {
	const { q, locale } = questions.find((item) => item.id === id)!;
	const { queries } = recorded.rewrites.find((item) => item.id === id)!;
	return { id, q, locale: locale as Locale, queries, expected };
}

function definition(id: string, locale: Locale, q: string) {
	return { id, q, locale, queries: ["Ben ha Elohim", "Hijo de Dios significado", "Hijos de Elohim"], expected: ben };
}

export const cases = [
	definition("ben-typo", "es", "Que sginifica ben ha elohim?"),
	definition("ben-es", "es", "Que significa ben ha elohim?"),
	definition("ben-en", "en", "What does ben ha elohim mean?"),
	definition("ben-he", "he", "מה פירוש בן האלהים?"),
	definition("ben-joined", "es", "¿Qué significa Ben HaElohim?"),
	{
		id: "iyov",
		locale: "es",
		q: "¿Quiénes son los bene ha'elohim en Iyov 1:6?",
		queries: ["hijos de Elohim Job 1:6", "Benei Elohim Iyov"],
		expected: [benei],
	},
	replay("son-of-man-en", son),
	replay("son-of-man-es", son),
	replay("aba-en", aba),
	replay("aba-es", aba),
	replay("mt5-abolish", [matthew]),
	replay("abolio-es", [matthew, torah + "#Efesios y Colosenses: qué fue quitado"]),
] as const;
