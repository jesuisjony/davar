import { useEffect, useState } from "react";
import {
	searchAssemblyCities,
	type CityChoice,
	type CitySearch,
} from "@davar/shared/assemblyCitySearch";
import { productApi, useSession } from "../account/session";
import { Action, Copy, Field } from "../product/ui";
import { assembliesErrorMessage } from "@davar/shared/assembliesPresentation";
import { useTranslation } from "@/src/i18n/useTranslation";
export function CityPicker({
	onSaved,
	onChoose,
}: {
	onSaved?: () => void;
	onChoose?: (city: CityChoice) => void;
}) {
	const { t } = useTranslation();
	const [query, setQuery] = useState("");
	const [{ cities, error }, setSearch] = useState<CitySearch>({ cities: [] });
	const [busy, setBusy] = useState(false);
	useEffect(() => searchAssemblyCities(productApi, query, setSearch), [query]);
	const refresh = useSession((s) => s.refresh);
	async function choose(selection: string) {
		setBusy(true);
		setSearch({ cities });
		try {
			await productApi.request("/account/city", {
				method: "PATCH",
				body: { selection },
			});
			await refresh();
			onSaved?.();
			setSearch({ cities: [] });
		} catch (e) {
			setSearch({ cities, error: assembliesErrorMessage(e) });
		} finally {
			setBusy(false);
		}
	}
	return (
		<>
			<Field
				label={t("assemblies.city.search")}
				value={query}
				onChange={(text) => {
					if (!busy) setQuery(text);
				}}
			/>
			{error ? <Copy>{t(error)}</Copy> : null}
			{cities.map((c) => (
				<Action
					key={c.selection}
					label={c.city + ", " + c.country}
					disabled={busy}
					onPress={() => (onChoose ? onChoose(c) : void choose(c.selection))}
				/>
			))}
		</>
	);
}
