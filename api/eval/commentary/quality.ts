import fr from "../../../locales/fr.json";
import en from "../../../locales/en.json";
import es from "../../../locales/es.json";
import he from "../../../locales/he.json";
const { chipLocale, followUpQuestions } = require("../../../shared/commentaryChat");
import type { AnswerOutcome } from "../../src/services/commentaryAnswer";
import { detectLanguage, isEditorial, type AnswerLocale } from "../../src/services/commentaryText";

const translations = { en, es, he, fr };

export function hasBreakdown(id: string, text: string) {
	const plain = text
		.toLowerCase()
		.replace(/[*_״]/g, "")
		.replace(/[\u0591-\u05c7]/g, "");
	if (id.startsWith("ben-")) {
		return (
			/(?:\bben\b|בן).{0,24}(?:\bson\b|\bhijo\b|ילד|צאצא|בן של)/su.test(plain) &&
			/(?:\bha\b|ה־|ה[׳']?).{0,24}(?:article|artículo|יידוע)/su.test(plain) &&
			/(?:elohim|אלהים|אלוהים).{0,24}(?:god|dios|divin|אלוהות|אלוקים|הבורא)/su.test(plain)
		);
	}
	if (id.startsWith("aba-")) return /(?:abb?[aá]|אבא).{0,36}(?:father|padre|אב )/su.test(plain);
	if (id.startsWith("son-of-man-")) {
		return (
			/\b(ben|bar)\b.{0,24}\b(son|hijo)\b/su.test(plain) &&
			/\b(adam|enash)\b.{0,24}\b(man|hombre|human[oa]?)\b/su.test(plain)
		);
	}
	return true;
}

export function qualityIssues(id: string, locale: AnswerLocale, outcome: AnswerOutcome, ui: AnswerLocale) {
	if (outcome.kind !== "answered") return [outcome.kind];
	const issues: string[] = [];
	const language = detectLanguage(outcome.text);
	if (language !== locale) issues.push("answer_language");
	const available = new Set(outcome.trace.evidence.map((item) => item.source_id));
	const cited = new Set(outcome.citations.map((item) => item.source_id));
	if (available.size >= 3 && cited.size < 3) issues.push("source_count");
	if (!hasBreakdown(id, outcome.text)) issues.push("word_breakdown");
	if (isEditorial(outcome.text)) issues.push("editorial");
	const shown = chipLocale({ locale }, ui) as AnswerLocale;
	const chips = followUpQuestions(outcome, null, shown);
	const labels = translations[shown].commentaryChat.followUps;
	if (
		!chips.length ||
		chips.some(({ key }: { key: string }) => {
			const name = key.split(".").at(-1) as keyof typeof labels;
			return (
				language === "unknown" ||
				!labels[name] ||
				labels[name] !== translations[language].commentaryChat.followUps[name]
			);
		})
	)
		issues.push("chip_language");
	return issues;
}
