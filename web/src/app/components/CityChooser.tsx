import { useEffect, useState } from "react";
import {
	searchAssemblyCities,
	type CitySearch,
	type CityChoice,
} from "@davar/shared/assemblyCitySearch";
import { assembliesErrorMessage } from "@davar/shared/assembliesPresentation";
import { type AppLanguage, useTranslation } from "../hooks/useTranslation";
import { productApi } from "../services/productApi";

export function CityChooser({
	language,
	onChoose,
}: {
	language: AppLanguage;
	onChoose: (city: CityChoice) => Promise<void>;
}) {
	const { t } = useTranslation(language);
	const [query, setQuery] = useState("");
	const [{ cities, error }, setSearch] = useState<CitySearch>({ cities: [] });
	const [busy, setBusy] = useState(false);
	useEffect(() => searchAssemblyCities(productApi, query, setSearch), [query]);
	return (
		<div className="space-y-3">
			<label className="flex flex-col gap-2">
				{t("assemblies.city.search")}
				<input
					disabled={busy}
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					className="rounded-xl p-3 border border-[var(--neomorph-border)] bg-[var(--neomorph-bg)]"
				/>
			</label>
			{error ? <p role="status">{t(error)}</p> : null}
			{cities.map((city) => (
				<button
					type="button"
					key={city.selection}
					disabled={busy}
					className="block w-full text-start p-3 rounded-xl bg-[var(--neomorph-bg)]"
					onClick={() => {
						setBusy(true);
						void onChoose(city)
							.then(() => setSearch({ cities: [] }))
							.catch((e) =>
								setSearch({ cities, error: assembliesErrorMessage(e) }),
							)
							.finally(() => setBusy(false));
					}}
				>
					{city.city}, {city.country}
				</button>
			))}
		</div>
	);
}
