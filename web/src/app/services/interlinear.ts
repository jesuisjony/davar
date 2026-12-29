import type { BookGlosses, Glosses } from "@davar/shared/interlinear";
import {
	interlinearBookPath,
	interlinearGlossesPath,
} from "@davar/shared/staticDataPaths";
import { fetchJson } from "./staticDataFetch";

export function loadBookGlosses(book: string) {
	return fetchJson<BookGlosses>(`/data/${interlinearBookPath(book)}`);
}

export {
	type BookGlosses,
	type Glosses,
	resolveGloss,
} from "@davar/shared/interlinear";

export function loadGlosses() {
	return fetchJson<Glosses>(`/data/${interlinearGlossesPath()}`);
}
