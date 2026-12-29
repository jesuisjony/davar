import {
	greekStrongFamily,
	parseSourceStrong,
} from "./greekBesorah";
import type { LexiconEntryAsset } from "./lexiconAssets";
import type { AppLanguage } from "./translationConfig";

export type Glosses = Record<string, LexiconEntryAsset["gloss"]>;

type Occurrence = [en: string | null, fr?: string | null, es?: string | null] | null;
export type BookGlosses = Record<string, Occurrence[]>;

export function resolveGloss(
	glosses: Glosses,
	strong: string | undefined,
	language: AppLanguage,
	occurrence?: Occurrence,
) {
	const contextual = occurrence?.[language === "fr" ? 1 : language === "es" ? 2 : 0];
	if (contextual) return contextual;
	const id = parseSourceStrong(strong?.toUpperCase());
	if (!id) return;
	const key = id.startsWith("G")
		? greekStrongFamily(id)
		: id.replace(/^H0*/, "H").replace(/[A-Z]$/, "");
	const gloss = glosses[key];
	return (
		gloss?.[language === "he" ? "en" : language]?.trim() || gloss?.en?.trim()
	);
}
