import type { WordEntry } from "./wordEntry";

const labels = {
	en: {
		moreDetail: "Show more",
		meanings: "Meanings",
		verse: "In this verse:",
		more: "More information",
		moreSenses: (count: number) => `Show more senses (${count})`,
		empty: "Definition unavailable",
		proper: "Proper name",
		aramaic: "Aramaic",
		fallback: { en: "In English", es: "In Spanish", fr: "In French" },
	},
	es: {
		moreDetail: "Ver más",
		meanings: "Significados",
		verse: "En este versículo:",
		more: "Más información",
		moreSenses: (count: number) => `Ver más sentidos (${count})`,
		empty: "Definición no disponible",
		proper: "Nombre propio",
		aramaic: "Arameo",
		fallback: { en: "En inglés", es: "En español", fr: "En francés" },
	},
	fr: {
		moreDetail: "Voir plus",
		meanings: "Sens",
		verse: "Dans ce verset :",
		more: "Plus d’informations",
		moreSenses: (count: number) => `Voir plus de sens (${count})`,
		empty: "Définition indisponible",
		proper: "Nom propre",
		aramaic: "Araméen",
		fallback: { en: "En anglais", es: "En espagnol", fr: "En français" },
	},
	he: {
		moreDetail: "הצג עוד",
		meanings: "משמעויות",
		verse: "בפסוק זה:",
		more: "מידע נוסף",
		moreSenses: (count: number) => `משמעויות נוספות (${count})`,
		empty: "אין הגדרה זמינה",
		proper: "שם פרטי",
		aramaic: "ארמית",
		fallback: { en: "באנגלית", es: "בספרדית", fr: "בצרפתית" },
	},
};

export function interlinearLabels(
	language: keyof typeof labels,
	fallback?: WordEntry["fallbackFrom"],
) {
	const localized = labels[language];
	return {
		...localized,
		fallback: fallback ? localized.fallback[fallback] : "",
	};
}
