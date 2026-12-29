import {
	greekStrongFamily,
	parseSourceStrong,
} from "@davar/shared/greekBesorah";
import type { LexiconEntryAsset } from "@davar/shared/lexiconAssets";
import { interlinearGlossesPath } from "@davar/shared/staticDataPaths";
import type { AppLanguage } from "../hooks/useTranslation";
import { fetchJson } from "./staticDataFetch";

export type Glosses = Record<string, LexiconEntryAsset["gloss"]>;

export function loadGlosses() {
	return fetchJson<Glosses>(`/data/${interlinearGlossesPath()}`);
}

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
