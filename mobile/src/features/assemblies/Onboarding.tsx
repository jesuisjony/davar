import { CityPicker } from "./CityPicker";
import { useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { productApi, useSession } from "../account/session";
import { Action, Copy, Field, useProductStyle } from "../product/ui";
import {
	qahalQuestionIds,
	qahalQuestionKey,
} from "@davar/shared/qahalQuestions";
import { assembliesErrorMessage } from "@davar/shared/assembliesPresentation";
import { useTranslation } from "@/src/i18n/useTranslation";
export function Onboarding() {
	const account = useSession((s) => s.account)!;
	const refresh = useSession((s) => s.refresh);
	const { colors, rtl } = useProductStyle();
	const { t } = useTranslation();
	const [name, setName] = useState(
		account.display_name === "Reader" ? "" : account.display_name,
	);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const profile = account.profile;
	const questions = qahalQuestionIds(profile.experience);
	const next = questions.find((key) => profile.answers?.[key] === undefined);
	async function save(body: unknown) {
		setBusy(true);
		setError("");
		try {
			await productApi.request("/account", { method: "PATCH", body });
			await refresh();
		} catch (e) {
			setError(assembliesErrorMessage(e));
		} finally {
			setBusy(false);
		}
	}
	const title = t(
		!profile.experience
			? "assemblies.onboarding.pathTitle"
			: next
				? qahalQuestionKey(next)
				: !profile.gender
					? "assemblies.onboarding.nameTitle"
					: !profile.city
						? "assemblies.onboarding.cityTitle"
						: "assemblies.onboarding.visibilityTitle",
	);
	function choice(
		label: string,
		description: string,
		action: () => void,
		disabled = false,
	) {
		return (
			<Pressable
				accessibilityRole="button"
				accessibilityLabel={label}
				disabled={busy || disabled}
				onPress={action}
				style={{
					padding: 18,
					borderRadius: 16,
					borderWidth: 1,
					borderColor: colors.border,
					backgroundColor: colors.surface,
					flexDirection: rtl ? "row-reverse" : "row",
					gap: 12,
					alignItems: "center",
					opacity: disabled || busy ? 0.5 : 1,
				}}
			>
				<View style={{ flex: 1, gap: 4 }}>
					<Text
						style={{
							fontFamily: "Inter_600SemiBold",
							fontSize: 14,
							color: colors.textPrimary,
							textAlign: rtl ? "right" : "left",
							writingDirection: rtl ? "rtl" : "ltr",
						}}
					>
						{label}
					</Text>
					<Text
						style={{
							fontFamily: "Inter_400Regular",
							fontSize: 12,
							color: colors.textSecondary,
						}}
					>
						{description}
					</Text>
				</View>
				<ChevronRight size={18} color={colors.textSecondary} />
			</Pressable>
		);
	}
	return (
		<View style={{ gap: 18, paddingTop: 28 }}>
			<Text
				accessibilityRole="header"
				style={{
					fontFamily: "Manrope_600SemiBold",
					fontSize: 34,
					lineHeight: 38,
					color: colors.textPrimary,
					textAlign: "center",
				}}
			>
				{title}
			</Text>
			{error ? <Copy>{t(error)}</Copy> : null}
			{!profile.experience ? (
				<>
					<Copy>{t("assemblies.onboarding.pathIntro")}</Copy>
					{choice(
						t("assemblies.onboarding.experience.starting"),
						t("assemblies.onboarding.hints.starting"),
						() => void save({ profile: { experience: "starting" } }),
					)}
					{choice(
						t("assemblies.onboarding.experience.experienced"),
						t("assemblies.onboarding.hints.confess"),
						() => void save({ profile: { experience: "experienced" } }),
					)}
					{choice(
						t("assemblies.onboarding.experience.leader"),
						t("assemblies.onboarding.hints.leader"),
						() => void save({ profile: { experience: "leader" } }),
					)}
				</>
			) : next ? (
				<>
					<Text
						style={{
							fontFamily: "Inter_400Regular",
							fontSize: 12,
							color: colors.textSecondary,
							textAlign: "center",
						}}
					>
						{t("assemblies.onboarding.progress", {
							current: questions.indexOf(next) + 1,
							total: questions.length,
						})}
					</Text>
					{choice(
						t("assemblies.onboarding.yes"),
						t("assemblies.onboarding.hints.confess"),
						() =>
							void save({
								profile: { answers: { ...profile.answers, [next]: true } },
							}),
					)}
					{choice(
						t("assemblies.onboarding.no"),
						t("assemblies.onboarding.hints.notReady"),
						() =>
							void save({
								profile: { answers: { ...profile.answers, [next]: false } },
							}),
					)}
				</>
			) : !profile.gender ? (
				<>
					<Field
						label={t("assemblies.onboarding.nameTitle")}
						value={name}
						onChange={setName}
					/>
					<Copy>{t("assemblies.onboarding.genderNote")}</Copy>
					{choice(
						t("assemblies.gender.male"),
						"",
						() =>
							void save({ display_name: name, profile: { gender: "male" } }),
						!name.trim(),
					)}
					{choice(
						t("assemblies.gender.female"),
						"",
						() =>
							void save({ display_name: name, profile: { gender: "female" } }),
						!name.trim() || profile.experience === "leader",
					)}
				</>
			) : !profile.city ? (
				<>
					<Copy>{t("assemblies.onboarding.cityPrivacy")}</Copy>
					<CityPicker />
				</>
			) : (
				<>
					<Copy>{t("assemblies.onboarding.visibilityIntro")}</Copy>
					<View
						style={{
							flexDirection: rtl ? "row-reverse" : "row",
							alignItems: "center",
							gap: 12,
						}}
					>
						<View style={{ flex: 1 }}>
							<Copy>{t("assemblies.onboarding.visibleNearby")}</Copy>
							<Text style={{ fontSize: 12, color: colors.textSecondary }}>
								{t("assemblies.onboarding.shareYourNameCity")}
							</Text>
						</View>
						<Switch
							accessibilityLabel={t("assemblies.onboarding.visibleNearby")}
							disabled={busy}
							value={account.discoverable}
							onValueChange={(value) => void save({ discoverable: value })}
						/>
					</View>
					<Copy>{t("assemblies.onboarding.contactHidden")}</Copy>
					<Action
						label={t("assemblies.onboarding.continueToAssemblies")}
						disabled={busy}
						onPress={() =>
							void save({ profile: { visibility_reviewed: true } })
						}
					/>
				</>
			)}
		</View>
	);
}
