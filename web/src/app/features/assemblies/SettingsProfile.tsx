import { assembliesErrorMessage } from "@davar/shared/assembliesPresentation";
import type { CityChoice } from "@davar/shared/assemblyCitySearch";
import { ProductApiError } from "@davar/shared/productClient";
import type { Account } from "@davar/shared/productContracts";
import { useEffect, useState } from "react";
import { CityChooser } from "../../components/CityChooser";
import { type AppLanguage, useTranslation } from "../../hooks/useTranslation";
import { productApi } from "../../services/productApi";

type Draft =
	| { field: "city"; city?: CityChoice }
	| { field: "name" | "gender" | "experience" | "birth_date"; value: string };

const action =
	"py-2 text-sm font-medium text-[var(--accent)] disabled:opacity-50";
const input =
	"w-full rounded-xl border border-[var(--border)] bg-[var(--neomorph-bg)] p-3";

export function SettingsProfile({
	account,
	onAccount,
	language,
	busy,
	run,
}: {
	account: Account;
	onAccount: (account: Account) => void;
	language: AppLanguage;
	busy: boolean;
	run: (action: () => Promise<void>) => Promise<void>;
}) {
	const { t } = useTranslation(language);
	const [draft, setDraft] = useState<Draft | null>(null);
	const [error, setError] = useState("");
	const [saved, setSaved] = useState<Draft["field"] | null>(null);
	useEffect(() => {
		if (!saved) return;
		const timer = setTimeout(() => setSaved(null), 3000);
		return () => clearTimeout(timer);
	}, [saved]);

	const { city, gender, experience, birth_date } = account.profile;
	const canChangePath = experience === "experienced" || experience === "leader";
	const genders = {
		male: t("assemblies.gender.male"),
		female: t("assemblies.gender.female"),
	};
	const paths = {
		experienced: t("assemblies.onboarding.experience.experienced"),
		leader: t("assemblies.onboarding.experience.leader"),
	};
	const path =
		experience === "starting"
			? t("assemblies.onboarding.experience.starting")
			: experience && paths[experience];

	function edit(next: Draft | null) {
		setDraft(next);
		setError("");
		setSaved(null);
	}

	async function save(change: Draft) {
		setError("");
		try {
			if (change.field === "city") {
				if (!change.city) return;
				await productApi.request("/account/city", {
					method: "PATCH",
					body: { selection: change.city.selection },
				});
				onAccount(await productApi.request<Account>("/account"));
			} else {
				const value = change.value.trim();
				if (change.field === "name") {
					const result = await productApi.request<{ available: boolean }>(
						"/account/name-availability",
						{
							method: "POST",
							body: { display_name: value },
						},
					);
					if (!result.available) {
						setError("assemblies.v2.settings.nameTaken");
						return;
					}
				}
				onAccount(
					await productApi.request<Account>("/account", {
						method: "PATCH",
						body:
							change.field === "name"
								? { display_name: value }
								: { profile: { [change.field]: value || null } },
					}),
				);
			}
			setDraft(null);
			setSaved(change.field);
		} catch (e) {
			setError(
				e instanceof ProductApiError && e.code === "female_leader_forbidden"
					? "assemblies.v2.settings.femaleLeader"
					: assembliesErrorMessage(e),
			);
		}
	}

	function editor(label: string, change: Draft) {
		if (change.field === "city") {
			return change.city ? (
				<p>
					{change.city.city}, {change.city.country}
				</p>
			) : (
				<CityChooser
					language={language}
					onChoose={async (city) => edit({ field: "city", city })}
				/>
			);
		}
		const props = {
			"aria-label": label,
			className: input,
			value: change.value,
			disabled: busy,
		};
		if (change.field === "gender" || change.field === "experience") {
			const options = change.field === "gender" ? genders : paths;
			return (
				<select
					{...props}
					onChange={(e) => edit({ ...change, value: e.target.value })}
				>
					{!change.value && (
						<option value="" disabled>
							{t("assemblies.v2.settings.missing")}
						</option>
					)}
					{Object.entries(options).map(([value, text]) => (
						<option key={value} value={value}>
							{text}
						</option>
					))}
				</select>
			);
		}
		return (
			<input
				{...props}
				type={change.field === "name" ? "text" : "date"}
				maxLength={100}
				onChange={(e) => edit({ ...change, value: e.target.value })}
			/>
		);
	}

	function row(
		label: string,
		value: string | null | undefined,
		initial: Draft,
	) {
		const editing = draft?.field === initial.field;
		const pathRow = initial.field === "experience";
		return (
			<div className="space-y-2 py-3">
				<div className="flex items-center justify-between gap-4">
					<div className="min-w-0">
						<p className="text-sm text-[var(--text-secondary)]">{label}</p>
						{!editing && (
							<p className="break-words">
								<bdi>{value || t("assemblies.v2.settings.missing")}</bdi>
							</p>
						)}
					</div>
					{saved === initial.field && (
						<span role="status" className="text-sm">
							{t("assemblies.v2.settings.saved")}
						</span>
					)}
					{!draft && (!pathRow || canChangePath) && (
						<button
							type="button"
							className={action}
							disabled={busy}
							aria-label={`${t("assemblies.v2.settings.edit")} ${label}`}
							onClick={() => edit(initial)}
						>
							{t("assemblies.v2.settings.edit")}
						</button>
					)}
				</div>
				{pathRow && (editing || !canChangePath) && (
					<p className="text-sm text-[var(--text-secondary)]">
						{t("assemblies.v2.settings.pathNote")}
					</p>
				)}
				{editing && (
					<fieldset className="space-y-2" disabled={busy}>
						{editor(label, draft)}
						{error && (
							<p role="alert" className="text-sm">
								{t(error)}
							</p>
						)}
						<div className="flex justify-end gap-5">
							<button
								type="button"
								className="py-2 text-sm"
								disabled={busy}
								onClick={() => edit(null)}
							>
								{t("assemblies.v2.withdraw.cancel")}
							</button>
							<button
								type="button"
								className={action}
								disabled={
									busy ||
									(draft.field === "city"
										? !draft.city
										: draft.field !== "birth_date" && !draft.value.trim())
								}
								onClick={() => void run(() => save(draft))}
							>
								{t("assemblies.management.save")}
							</button>
						</div>
					</fieldset>
				)}
			</div>
		);
	}

	return (
		<div>
			<h2 className="mb-3 text-base font-semibold">
				{t("assemblies.v2.settings.profile")}
			</h2>
			<div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] px-5">
				{row(t("assemblies.v2.settings.name"), account.display_name, {
					field: "name",
					value: account.display_name ?? "",
				})}
				{row(t("assemblies.v2.settings.city"), city, { field: "city" })}
				{row(t("assemblies.v2.settings.gender"), gender && genders[gender], {
					field: "gender",
					value: gender ?? "",
				})}
				{row(t("assemblies.v2.settings.experience"), path, {
					field: "experience",
					value: experience ?? "",
				})}
				{row(t("assemblies.v2.settings.birthDate"), birth_date, {
					field: "birth_date",
					value: birth_date ?? "",
				})}
				{account.leader_verified && (
					<p className="py-3 text-sm">{t("assemblies.v2.settings.verified")}</p>
				)}
			</div>
		</div>
	);
}
