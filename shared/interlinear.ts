import {
	greekStrongFamily,
	parseSourceStrong,
} from "./greekBesorah";
import type { LexiconEntryAsset } from "./lexiconAssets";
import type { AppLanguage } from "./translationConfig";

export type Glosses = Record<string, LexiconEntryAsset["gloss"]>;

export function resolveGloss(
	glosses: Glosses,
	strong: string | undefined,
	language: AppLanguage,
) {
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
