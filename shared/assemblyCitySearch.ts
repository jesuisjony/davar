import { assembliesErrorMessage } from "./assembliesPresentation";
import type { ProductClient } from "./productClient";

export type CityChoice = {
	city: string;
	country: string;
	selection: string;
};

export type CitySearch = {
	cities: CityChoice[];
	error?: ReturnType<typeof assembliesErrorMessage>;
};

export function searchAssemblyCities(
	client: ProductClient,
	query: string,
	publish: (result: CitySearch) => void,
) {
	const term = query.trim();
	publish({ cities: [] });
	if (term.length < 2) return;

	const controller = new AbortController();
	const { signal } = controller;
	const timer = setTimeout(async () => {
		try {
			const { cities } = await client.request<{ cities: CityChoice[] }>(
				`/cities?q=${encodeURIComponent(term)}`,
				{ signal },
			);
			if (!signal.aborted) publish({ cities });
		} catch (error) {
			if (!signal.aborted)
				publish({ cities: [], error: assembliesErrorMessage(error) });
		}
	}, 300);

	return () => {
		clearTimeout(timer);
		controller.abort();
	};
}
