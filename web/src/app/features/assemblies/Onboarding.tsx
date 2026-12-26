import { Check, UserRound } from "lucide-react";
import { type ReactNode, useState, useEffect, useRef } from "react";
import type { Account } from "@davar/shared/productContracts";
import {
	qahalPathUpdate,
	qahalQuestionKey,
	qahalOnboardingStep,
} from "@davar/shared/qahalQuestions";
import { type AppLanguage, useTranslation } from "../../hooks/useTranslation";
import { productApi } from "../../services/productApi";
import { checkAssemblyName } from "@davar/shared/assemblyName";
import { useEffect as useNameEffect } from "react";
import { NearbyVisibility } from "./NearbyVisibility";
import type { AssemblyButton } from "./types";

export function AssemblyOnboarding({
	account,
	busy,
	run,
	save,
	city,
	language,
}: {
	account: Account;
	busy: boolean;
	city: (onSaved: () => void) => ReactNode;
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
	const [cursor, setCursor] = useState<number>();
	const { step, next, questions: keys, index, forward } =
		qahalOnboardingStep(profile, cursor);
	function advance(body: unknown) {
		return run(async () => {
			await save(body);
			setCursor(forward);
		});
	}
	function finishCity() {
		setCursor((current) => current === index ? undefined : current);
	}
	const [hint, setHint] = useState("");
	const checkingName = step === "name";
	useNameEffect(() => {
		if (checkingName) return checkAssemblyName(productApi, name, language, setHint);
	}, [checkingName, name, language]);

	const [choice, setChoice] = useState<string>();
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
	useEffect(() => () => {
		if (timer.current) clearTimeout(timer.current);
		timer.current = null;
	}, []);

	function optionRow(
		label: string,
		description: string | null,
		selected: boolean,
		onClick: () => Promise<void>,
		disabled = false,
	) {
		selected = choice ? label === choice : selected;
		return (
			<button
				type="button"
				aria-label={label}
				aria-pressed={selected}
				disabled={busy || disabled || !!choice}
				onClick={() => {
					if (timer.current) return;
					setChoice(label);
					timer.current = setTimeout(() => {
						timer.current = null;
						void onClick().finally(() => setChoice(undefined));
					}, 240);
				}}
				className="qahal-option"
			>
				<span className="min-w-0 flex-1">
					<span className="qahal-row-title block">{label}</span>
					{description ? (
						<span className="qahal-row-meta block">
							{description}
						</span>
					) : null}
				</span>
				<span
					className={`qahal-radio ${selected ? "qahal-radio--on" : ""}`}
					aria-hidden="true"
				>
					{selected ? <Check size={14} strokeWidth={2.5} /> : null}
				</span>
			</button>
		);
	}

	let body: ReactNode = null;
	if (step === "experience") {
		const hints = {
			starting: "assemblies.onboarding.hints.starting",
			experienced: "assemblies.onboarding.hints.confess",
			leader: "assemblies.onboarding.hints.leader",
		} as const;
		body = (
			<>
				<h2 className="qahal-title">{t("assemblies.onboarding.pathTitle")}</h2>
				<div>
					{(["starting", "experienced", "leader"] as const).map((experience) => (
						<div key={experience}>
							{optionRow(
								t(`assemblies.onboarding.experience.${experience}`),
								t(hints[experience]),
								profile.experience === experience,
								() => advance(qahalPathUpdate(profile, experience)),
							)}
						</div>
					))}
				</div>
			</>
		);
	} else if (step === "questions" && next) {
		body = (
			<>
				<div className="flex flex-col gap-2">
					<h2 className="qahal-title grid">
						{keys.map((key) => (
							<span
								key={key}
								aria-hidden={key !== next}
								className={`col-start-1 row-start-1 ${key === next ? "" : "invisible"}`}
							>
								{t(qahalQuestionKey(key))}
							</span>
						))}
					</h2>
					<p className="qahal-subtitle">
						{t("assemblies.onboarding.progress", {
							current: keys.indexOf(next) + 1,
							total: keys.length,
						})}
					</p>
				</div>
				<div>
					{optionRow(
						t("assemblies.onboarding.yes"),
						t("assemblies.onboarding.hints.confess"),
						profile.answers?.[next] === true,
						() => advance({
							profile: { answers: { ...profile.answers, [next]: true } },
						}),
					)}
					{optionRow(
						t("assemblies.onboarding.no"),
						t("assemblies.onboarding.hints.notReady"),
						profile.answers?.[next] === false,
						() => advance({
							profile: { answers: { ...profile.answers, [next]: false } },
						}),
					)}
				</div>
			</>
		);
	} else if (step === "name") {
		body = (
			<>
				<h2 className="qahal-title">{t("assemblies.onboarding.nameTitle")}</h2>
				<div className="flex flex-col gap-2">
					<label className="qahal-input-wrap">
						<UserRound size={16} aria-hidden="true" />
						<input
							aria-label={t("assemblies.onboarding.nameTitle")}
							value={name}
							onChange={(e) => setName(e.target.value)}
							className="qahal-input"
						/>
					</label>
					<p role="status" className="qahal-row-meta min-h-5">{hint}</p>
				</div>
				<div>
					<p className="qahal-row-meta">
						{t("assemblies.onboarding.genderNote")}
					</p>
					{optionRow(
						t("assemblies.gender.male"),
						null,
						profile.gender === "male",
						() => advance({ display_name: name, profile: { gender: "male" } }),
						!name.trim(),
					)}
					{optionRow(
						t("assemblies.gender.female"),
						null,
						profile.gender === "female",
						() => advance({ display_name: name, profile: { gender: "female" } }),
						!name.trim() || profile.experience === "leader",
					)}
				</div>
			</>
		);
	} else if (step === "city") {
		body = (
			<>
				<div className="flex flex-col gap-2">
					<h2 className="qahal-title">{t("assemblies.onboarding.cityTitle")}</h2>
					<p className="qahal-subtitle">
						{t("assemblies.onboarding.cityIntro")}
					</p>
				</div>
				{city(finishCity)}
			</>
		);
	} else if (step === "visibility") {
		body = (
			<>
				<div className="flex flex-col gap-2">
					<h2 className="qahal-title">
						{t("assemblies.onboarding.visibilityTitle")}
					</h2>
					<p className="qahal-subtitle">
						{t("assemblies.onboarding.visibilityIntro")}
					</p>
				</div>
				<NearbyVisibility
					label={t("assemblies.onboarding.visibleNearby")}
					description={t("assemblies.onboarding.shareYourNameCity")}
					value={account.discoverable}
					disabled={busy}
					onChange={(discoverable) => run(() => save({ discoverable }))}
				/>
				<button
					type="button"
					disabled={busy}
					onClick={() =>
						run(() => save({ profile: { visibility_reviewed: true } }))
					}
					className="qahal-primary qahal-visibility-continue w-full"
				>
					{t("assemblies.continue")}
				</button>
			</>
		);
	}

	return (
		<div key={next ?? step} className="qahal-question">
			{index > 0 && (
				<button
					type="button"
					className="qahal-back"
					disabled={busy || !!choice}
					onClick={() => setCursor(index - 1)}
				>
					{t("assemblies.back")}
				</button>
			)}
			<div className="flex flex-col gap-6 py-4">{body}</div>
		</div>
	);
}
