import { assembliesErrorMessage } from "@davar/shared/assembliesPresentation";
import type { CityChoice } from "@davar/shared/assemblyCitySearch";
import { ProductApiError } from "@davar/shared/productClient";
import type { Account } from "@davar/shared/productContracts";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "@/src/i18n/useTranslation";
import { productApi, useSession } from "../account/session";
import { Card, Copy, Field, useProductStyle } from "../product/ui";
import { CityPicker } from "./CityPicker";
import { QuietButton, QuietTabs } from "./v2Ui";

type Edit =
	| { field: "name" | "birth_date" | "gender" | "experience"; value: string }
	| { field: "city"; choice?: CityChoice };

function canSave(edit: Edit) {
	if (edit.field === "city") return !!edit.choice;
	const value = edit.value.trim();
	if (edit.field !== "birth_date") return value.length > 0;
	if (!value) return true;
	const date = new Date(`${value}T00:00:00Z`);
	return (
		Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
	);
}

export function SettingsProfile({
	account,
	busy,
	run,
}: {
	account: Account;
	busy: boolean;
	run: (action: () => Promise<void>) => Promise<void>;
}) {
	const { t } = useTranslation();
	const { colors, rtl } = useProductStyle();
	const refresh = useSession((s) => s.refresh);
	const [draft, setDraft] = useState<Edit | null>(null);
	const [error, setError] = useState("");
	const [saved, setSaved] = useState<Edit["field"] | null>(null);
	useEffect(() => {
		if (!saved) return;
		const timeout = setTimeout(() => setSaved(null), 3000);
		return () => clearTimeout(timeout);
	}, [saved]);

	const { city, experience, gender, birth_date } = account.profile;
	const genders = {
		male: t("assemblies.gender.male"),
		female: t("assemblies.gender.female"),
	};
	const paths = {
		leader: t("assemblies.onboarding.experience.leader"),
		experienced: t("assemblies.onboarding.experience.experienced"),
	};
	const path =
		experience === "starting"
			? t("assemblies.onboarding.experience.starting")
			: experience && paths[experience];
	const direction = rtl ? "row-reverse" : "row";

	function edit(next: Edit | null) {
		setSaved(null);
		setError("");
		setDraft(next);
	}

	async function save(change: Edit) {
		setError("");
		try {
			if (change.field === "city") {
				if (!change.choice) return;
				await productApi.request("/account/city", {
					method: "PATCH",
					body: { selection: change.choice.selection },
				});
			} else {
				const value = change.value.trim();
				const body =
					change.field === "name"
						? { display_name: value }
						: { profile: { [change.field]: value || null } };
				if (change.field === "name") {
					const { available } = await productApi.request<{
						available: boolean;
					}>("/account/name-availability", { method: "POST", body });
					if (!available) {
						setError("assemblies.v2.settings.nameTaken");
						return;
					}
				}
				await productApi.request("/account", { method: "PATCH", body });
			}
			await refresh();
			setSaved(change.field);
			setDraft(null);
		} catch (cause) {
			setError(
				cause instanceof ProductApiError &&
					cause.code === "female_leader_forbidden"
					? "assemblies.v2.settings.femaleLeader"
					: assembliesErrorMessage(cause),
			);
		}
	}

	function editor(change: Edit, label: string) {
		if (change.field === "city") {
			return change.choice ? (
				<Copy>
					{change.choice.city}, {change.choice.country}
				</Copy>
			) : (
				<CityPicker onChoose={(choice) => edit({ field: "city", choice })} />
			);
		}
		const update = (value: string) => edit({ ...change, value });
		if (change.field === "experience" || change.field === "gender") {
			const options = change.field === "experience" ? paths : genders;
			return (
				<QuietTabs
					items={Object.entries(options).map(([key, label]) => ({
						key,
						label,
					}))}
					active={change.value}
					onSelect={update}
					disabled={busy}
				/>
			);
		}
		const date = change.field === "birth_date";
		return (
			<Field
				label={label}
				value={change.value}
				placeholder={date ? "YYYY-MM-DD" : undefined}
				maxLength={date ? 10 : 100}
				editable={!busy}
				onChange={update}
			/>
		);
	}

	function row(initial: Edit, label: string, display?: string | null) {
		const active = draft?.field === initial.field ? draft : null;
		const pathRow = initial.field === "experience";
		const readOnly =
			pathRow && experience !== "experienced" && experience !== "leader";
		const textInput =
			active?.field === "name" || active?.field === "birth_date";
		const editLabel = t("assemblies.v2.settings.edit");
		return (
			<View style={{ gap: 6 }}>
				{!textInput && (
					<View
						style={{ flexDirection: direction, gap: 12, alignItems: "center" }}
					>
						<View style={{ flex: 1 }}>
							<Text
								style={{
									color: colors.textSecondary,
									fontSize: 13,
									textAlign: rtl ? "right" : "left",
								}}
							>
								{label}
							</Text>
							{!active && (
								<Copy>{display || t("assemblies.v2.settings.missing")}</Copy>
							)}
						</View>
						{saved === initial.field && (
							<View accessibilityLiveRegion="polite">
								<Copy>{t("assemblies.v2.settings.saved")}</Copy>
							</View>
						)}
						{!draft && !readOnly && (
							<QuietButton
								centered
								label={editLabel}
								accessibilityLabel={`${editLabel} ${label}`}
								onPress={() => edit(initial)}
								disabled={busy}
							/>
						)}
					</View>
				)}
				{pathRow && (readOnly || active) && (
					<Copy>{t("assemblies.v2.settings.pathNote")}</Copy>
				)}
				{active && (
					<>
						{editor(active, label)}
						{error ? (
							<View accessibilityRole="alert">
								<Copy>{t(error)}</Copy>
							</View>
						) : null}
						<View
							style={{
								flexDirection: direction,
								gap: 24,
								justifyContent: "flex-end",
							}}
						>
							<QuietButton
								label={t("assemblies.v2.withdraw.cancel")}
								disabled={busy}
								onPress={() => edit(null)}
							/>
							<QuietButton
								label={t("assemblies.management.save")}
								disabled={busy || !canSave(active)}
								onPress={() => void run(() => save(active))}
							/>
						</View>
					</>
				)}
			</View>
		);
	}

	return (
		<Card>
			{row(
				{ field: "name", value: account.display_name ?? "" },
				t("assemblies.v2.settings.name"),
				account.display_name,
			)}
			{row({ field: "city" }, t("assemblies.v2.settings.city"), city)}
			{row(
				{ field: "gender", value: gender ?? "" },
				t("assemblies.v2.settings.gender"),
				gender && genders[gender],
			)}
			{row(
				{ field: "experience", value: experience ?? "" },
				t("assemblies.v2.settings.experience"),
				path,
			)}
			{row(
				{ field: "birth_date", value: birth_date ?? "" },
				t("assemblies.v2.settings.birthDate"),
				birth_date,
			)}
			{account.leader_verified && (
				<Copy>{t("assemblies.v2.settings.verified")}</Copy>
			)}
		</Card>
	);
}
