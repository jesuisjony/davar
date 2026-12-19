import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import { useState } from "react";
import { Text, View } from "react-native";
import { UserRound } from "lucide-react-native";
import {
	qahalOnboardingStep,
	qahalPathUpdate,
	qahalQuestionKey,
} from "@davar/shared/qahalQuestions";
import { checkAssemblyName } from "@davar/shared/assemblyName";
import { useEffect as useNameEffect } from "react";
import { assembliesErrorMessage } from "@davar/shared/assembliesPresentation";
import { useTranslation } from "@/src/i18n/useTranslation";
import { productApi, useSession } from "../account/session";
import { Card, Copy, useProductStyle } from "../product/ui";
import { CityPicker } from "./CityPicker";
import {
	OptionRow,
	PrimaryButton,
	QuietButton,
	ToggleRow,
	V2Input,
} from "./v2Ui";

function StepCaption({
	children,
	compact = false,
}: {
	children: string;
	compact?: boolean;
}) {
	const { colors, rtl } = useProductStyle();
	return (
		<Text
			style={{
				fontFamily: "Inter_400Regular",
				fontSize: compact ? 13 : 15,
				lineHeight: compact ? 19 : 22,
				color: colors.textSecondary,
				textAlign: rtl ? "right" : "left",
			}}
		>
			{children}
		</Text>
	);
}

export function Onboarding() {
	const account = useSession((s) => s.account)!;
	const refresh = useSession((s) => s.refresh);
	const { colors, rtl } = useProductStyle();
	const { t, language } = useTranslation();
	const [name, setName] = useState(
		account.display_name === "Reader" ? "" : account.display_name,
	);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const profile = account.profile;
	const [cursor, setCursor] = useState<number>();
	const { step, next, questions, index, forward } =
		qahalOnboardingStep(profile, cursor);
	function finishCity() {
		setCursor((current) => current === index ? undefined : current);
	}
	const [hint, setHint] = useState("");
	const checkingName = step === "name";
	useNameEffect(() => {
		if (checkingName) return checkAssemblyName(productApi, name, language, setHint);
	}, [checkingName, name, language]);

	const [choice, setChoice] = useState("");
	async function save(body: unknown, selected = "") {
		if (busy) return;
		setChoice(selected);
		setBusy(true);
		setError("");
		try {
			await Promise.all([
				productApi.request("/account", { method: "PATCH", body }),
				selected ? new Promise<void>((resolve) => setTimeout(resolve, 240)) : undefined,
			]);
			await refresh();
			if (selected) setCursor(forward);
		} catch (e) {
			setError(assembliesErrorMessage(e));
		} finally {
			setChoice("");
			setBusy(false);
		}
	}

	const title = t(
		step === "experience"
			? "assemblies.onboarding.pathTitle"
			: next
				? qahalQuestionKey(next)
				: step === "name"
					? "assemblies.onboarding.nameTitle"
					: step === "city"
						? "assemblies.onboarding.cityTitle"
						: "assemblies.onboarding.visibilityTitle",
	);

	return (
		<Animated.View
			key={next ?? step}
			entering={FadeIn.duration(320).reduceMotion(ReduceMotion.System)}
			style={{ gap: 20, paddingTop: 12 }}
		>
			{index > 0 && (
				<QuietButton
					label={t("assemblies.back")}
					disabled={busy}
					onPress={() => {
						setError("");
						setCursor(index - 1);
					}}
				/>
			)}
			<Text
				accessibilityRole="header"
				style={{
					fontFamily: "Manrope_600SemiBold",
					fontSize: 28,
					lineHeight: 33,
					color: colors.textPrimary,
					textAlign: rtl ? "right" : "left",
					writingDirection: rtl ? "rtl" : "ltr",
				}}
			>
				{title}
			</Text>
			{error ? <Copy>{t(error)}</Copy> : null}
			{step === "experience" ? (
				<>
					<StepCaption>{t("assemblies.onboarding.pathIntro")}</StepCaption>
					<View>
						<OptionRow
							title={t("assemblies.onboarding.experience.starting")}
							description={t("assemblies.onboarding.hints.starting")}
							selected={choice ? choice === "starting" : profile.experience === "starting"}
							disabled={busy}
							onPress={() => void save(qahalPathUpdate(profile, "starting"), "starting")}
						/>
						<OptionRow
							title={t("assemblies.onboarding.experience.experienced")}
							description={t("assemblies.onboarding.hints.confess")}
							selected={choice ? choice === "experienced" : profile.experience === "experienced"}
							disabled={busy}
							onPress={() =>
								void save(qahalPathUpdate(profile, "experienced"), "experienced")
							}
						/>
						<OptionRow
							title={t("assemblies.onboarding.experience.leader")}
							description={t("assemblies.onboarding.hints.leader")}
							selected={choice ? choice === "leader" : profile.experience === "leader"}
							disabled={busy}
							onPress={() => void save(qahalPathUpdate(profile, "leader"), "leader")}
						/>
					</View>
				</>
			) : next ? (
				<>
					<StepCaption compact>
						{t("assemblies.onboarding.progress", {
							current: questions.indexOf(next) + 1,
							total: questions.length,
						})}
					</StepCaption>
					<View>
						<OptionRow
							title={t("assemblies.onboarding.yes")}
							description={t("assemblies.onboarding.hints.confess")}
							selected={choice ? choice === "yes" : profile.answers?.[next] === true}
							disabled={busy}
							onPress={() =>
								void save({
									profile: { answers: { ...profile.answers, [next]: true } },
								}, "yes")
							}
						/>
						<OptionRow
							title={t("assemblies.onboarding.no")}
							description={t("assemblies.onboarding.hints.notReady")}
							selected={choice ? choice === "no" : profile.answers?.[next] === false}
							disabled={busy}
							onPress={() =>
								void save({
									profile: { answers: { ...profile.answers, [next]: false } },
								}, "no")
							}
						/>
					</View>
				</>
			) : step === "name" ? (
				<>
					<V2Input
						label={t("assemblies.onboarding.nameTitle")}
						value={name}
						onChange={setName}
						leading={<UserRound size={16} color={colors.textSecondary} />}
					/>
					<View accessibilityLiveRegion="polite" style={{ minHeight: 20 }}><Copy>{hint}</Copy></View>
					<StepCaption compact>{t("assemblies.onboarding.genderNote")}</StepCaption>
					<View>
						<OptionRow
							title={t("assemblies.gender.male")}
							selected={choice ? choice === "male" : profile.gender === "male"}
							disabled={busy || !name.trim()}
							onPress={() =>
								void save({ display_name: name, profile: { gender: "male" } }, "male")
							}
						/>
						<OptionRow
							title={t("assemblies.gender.female")}
							selected={choice ? choice === "female" : profile.gender === "female"}
							disabled={busy || !name.trim() || profile.experience === "leader"}
							onPress={() =>
								void save({
									display_name: name,
									profile: { gender: "female" },
								}, "female")
							}
						/>
					</View>
				</>
			) : step === "city" ? (
				<>
					<StepCaption>{t("assemblies.onboarding.cityPrivacy")}</StepCaption>
					<CityPicker onSaved={finishCity} />
				</>
			) : (
				<>
					<StepCaption>{t("assemblies.onboarding.visibilityIntro")}</StepCaption>
					<Card>
						<ToggleRow
							title={t("assemblies.onboarding.visibleNearby")}
							description={t("assemblies.onboarding.shareYourNameCity")}
							value={account.discoverable}
							disabled={busy}
							onValueChange={(value) => void save({ discoverable: value })}
						/>
					</Card>
					<Text
						style={{
							fontFamily: "Inter_400Regular",
							fontSize: 13,
							lineHeight: 19,
							color: colors.textSecondary,
							textAlign: rtl ? "right" : "left",
						}}
					>
						{t("assemblies.onboarding.contactHidden")}
					</Text>
					<PrimaryButton
						label={t("assemblies.onboarding.continueToAssemblies")}
						keepOpacity
						disabled={busy}
						onPress={() =>
							void save({ profile: { visibility_reviewed: true } })
						}
					/>
				</>
			)}
		</Animated.View>
	);
}
