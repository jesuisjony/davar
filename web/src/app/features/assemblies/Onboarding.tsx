import { useState, type ReactNode } from "react";
import type { Account } from "@davar/shared/productContracts";
import {
	qahalQuestionIds,
	qahalQuestionKey,
	type qahalOnboardingStep,
} from "@davar/shared/qahalQuestions";
import { type AppLanguage, useTranslation } from "../../hooks/useTranslation";
import type { AssemblyButton } from "./types";
export function AssemblyOnboarding({
	step,
	account,
	busy,
	run,
	save,
	city,
	button,
	language,
}: {
	step: NonNullable<ReturnType<typeof qahalOnboardingStep>>;
	account: Account;
	busy: boolean;
	city: ReactNode;
	button: AssemblyButton;
	language: AppLanguage;
	run: (action: () => Promise<void>) => Promise<void>;
	save: (body: unknown) => Promise<void>;
}) {
	const { t } = useTranslation(language);
	const profile = account.profile;
	const [name, setName] = useState(
		account.display_name === "Reader" ? "" : account.display_name,
	);
	const keys = qahalQuestionIds(profile.experience);
	const next = keys.find((key) => profile.answers?.[key] === undefined);
	let body: ReactNode = null;
	if (step === "experience")
		body = (
			<>
				<h2 className="text-[34px] text-center font-semibold">
					{t("assemblies.onboarding.pathTitle")}
				</h2>
				{(["starting", "experienced", "leader"] as const).map((experience) => (
					<div key={experience}>
						{button(t(`assemblies.onboarding.experience.${experience}`), () =>
							save({ profile: { experience } }),
						)}
					</div>
				))}
			</>
		);
	else if (step === "questions" && next)
		body = (
			<>
				<h2 className="text-[28px] font-semibold text-center">
					{t(qahalQuestionKey(next))}
				</h2>
				<p>
					{t("assemblies.onboarding.progress", {
						current: keys.indexOf(next) + 1,
						total: keys.length,
					})}
				</p>
				{button(t("assemblies.onboarding.yes"), () =>
					save({ profile: { answers: { ...profile.answers, [next]: true } } }),
				)}
				{button(t("assemblies.onboarding.no"), () =>
					save({ profile: { answers: { ...profile.answers, [next]: false } } }),
				)}
			</>
		);
	else if (step === "name")
		body = (
			<>
				<h2 className="text-[34px] text-center font-semibold">
					{t("assemblies.onboarding.nameTitle")}
				</h2>
				<label>
					{t("assemblies.onboarding.nameTitle")}
					<input
						value={name}
						onChange={(e) => setName(e.target.value)}
						className="block p-3 rounded-xl bg-[var(--neomorph-bg)]"
					/>
				</label>
				{button(
					t("assemblies.gender.male"),
					() => save({ display_name: name, profile: { gender: "male" } }),
					!name.trim(),
				)}
				{button(
					t("assemblies.gender.female"),
					() => save({ display_name: name, profile: { gender: "female" } }),
					!name.trim() || profile.experience === "leader",
				)}
			</>
		);
	else if (step === "city")
		body = (
			<>
				<p>{t("assemblies.onboarding.cityIntro")}</p>
				{city}
			</>
		);
	else if (step === "visibility")
		body = (
			<>
				<h2 className="text-[34px] text-center font-semibold">
					{t("assemblies.onboarding.visibilityTitle")}
				</h2>
				<label>
					<input
						type="checkbox"
						disabled={busy}
						checked={account.discoverable}
						onChange={(e) =>
							void run(() => save({ discoverable: e.target.checked }))
						}
					/>{" "}
					{t("assemblies.onboarding.shareMyNameCity")}
				</label>
				{button(t("assemblies.continue"), () =>
					save({ profile: { visibility_reviewed: true } }),
				)}
			</>
		);

	return body;
}
