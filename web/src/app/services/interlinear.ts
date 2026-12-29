import type { Glosses } from "@davar/shared/interlinear";
import { interlinearGlossesPath } from "@davar/shared/staticDataPaths";
import { fetchJson } from "./staticDataFetch";

export { type Glosses, resolveGloss } from "@davar/shared/interlinear";

export function loadGlosses() {
	return fetchJson<Glosses>(`/data/${interlinearGlossesPath()}`);
}
