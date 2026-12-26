import { visibleProvider } from "@davar/shared/telegram";
import { CircleCheck } from "lucide-react";
import {
	type Account,
	SIGN_IN_PROVIDERS,
	type SignInProvider,
} from "@davar/shared/productContracts";
import { brands, loadProviders, validEmail, resendLabel, watchResend, resendDeadline } from "@davar/shared/signIn";
import { useEffect, useId, useState } from "react";
import { NeumorphCard } from "../../components/NeumorphCard";
import { useProductCapabilities } from "../../hooks/useProductCapabilities";
import { type AppLanguage, useTranslation } from "../../hooks/useTranslation";
import { productApi } from "../../services/productApi";
import { ProductButton, productControls } from "../product/controls";

export function ProductSignIn({
	language,
	account,
	busy,
	run,
	onStatus,
	onEmailSent,
	compact = false,
}: {
	language: AppLanguage;
	account: Account | null;
	busy: boolean;
	run: (action: () => Promise<void>) => Promise<void>;
	compact?: boolean;
	onEmailSent?: () => void;
	onStatus: (message: string) => void;
}) {
	const [deadline, setDeadline] = useState(0);
	const [seconds, setSeconds] = useState(0);
	useEffect(() => watchResend(deadline, setSeconds), [deadline]);
	const [editingEmail, setEditingEmail] = useState(false);
	const [email, setEmail] = useState("");
	const [invalid, setInvalid] = useState(false);
	const errorId = useId();
	const [available, setAvailable] = useState<Set<SignInProvider>>();
	const { capabilities } = useProductCapabilities();
	const { t, isRTL } = useTranslation(language);
	const enabled = capabilities.flags.account_sign_in;
	useEffect(() => {
		if (!enabled) return;
		let active = true;
		void loadProviders(productApi).then((providers) => {
			if (active) setAvailable(providers);
		});
		return () => {
			active = false;
		};
	}, [enabled]);

	if (!enabled && !(compact && account)) {
		return (
			<NeumorphCard className="p-6">
				<p>{t("featureAvailability.signInUnavailable")}</p>
			</NeumorphCard>
		);
	}

	const emailDisabled = !enabled || busy || seconds > 0 || available?.has("email") === false;

	function start(provider: SignInProvider) {
		if (provider === "email" && emailDisabled) return;
		if (provider === "email" && !validEmail(email.trim())) {
			onStatus("");
			setInvalid(true);
			return;
		}
		setInvalid(false);
		if (provider === "email") {
			setDeadline(0);
			onStatus("");
		}
		void run(async () => {
			const result = await productApi.request<{ authorization_url: string; email_sent?: boolean }>(
				`/auth/${provider}/start`,
				{
					method: "POST",
					public: !account,
					body: {
						return_uri: window.location.origin + window.location.pathname,
						link: !!account,
						...(provider === "email" && { email: email.trim(), language }),
					},
				},
			);
			if (provider === "email") {
				if (!result.email_sent) throw new Error(t("settings.account.unavailable"));
				setSeconds(60);
				setDeadline(resendDeadline());
				onEmailSent?.();
			} else window.location.assign(result.authorization_url);
		});
	}

	const { field } = productControls(busy);
	const emailForm = (
		<form
			noValidate
			className="space-y-3"
			onSubmit={(event) => {
				event.preventDefault();
				start("email");
			}}
		>
			{field(
				t("settings.account.emailLabel"),
				email,
				(value) => {
					setEmail(value);
					setDeadline(0);
					setSeconds(0);
					onStatus("");
					setInvalid(false);
				},
				{
					type: "email",
					dir: "ltr",
					autoComplete: "email",
					placeholder: t("settings.account.emailPlaceholder"),
					"aria-invalid": invalid,
					"aria-describedby": invalid ? errorId : undefined,
				},
			)}
			{invalid && (
				<p id={errorId} role="alert" className="text-sm font-medium">
					{t("settings.account.invalidEmail")}
				</p>
			)}
			{deadline > 0 && (
				<div role="status" className="flex items-center gap-3 rounded-xl bg-emerald-500/10 p-3">
					<CircleCheck aria-hidden="true" className="shrink-0 text-emerald-600" />
					<span>{t("settings.account.emailSent")}</span>
				</div>
			)}
			<ProductButton
				type="submit"
				variant="primary"
				disabled={emailDisabled}
			>
				{deadline ? resendLabel(language, seconds) : t("settings.account.emailAction")}
			</ProductButton>
		</form>
	);

	if (compact && account) {
		return (
			<div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] px-5">
				{SIGN_IN_PROVIDERS.filter(visibleProvider).map((id) => {
					const linked = account.providers.includes(id);
					const label = id === "email" ? t("settings.account.emailLabel") : brands[id].label;
					const editing = id === "email" && editingEmail;
					const action = editing
						? t("settings.clearStorage.cancel")
						: linked
							? t("assemblies.v2.settings.changeEmail")
							: t("assemblies.v2.settings.connect");
					return (
						<div key={id} className="py-3">
							<div className="flex min-h-8 items-center gap-3">
								<span className="me-auto">{label}</span>
								{linked && (
									<span className="text-sm text-[var(--text-secondary)]">
										{t("assemblies.v2.settings.linked")}
									</span>
								)}
								{(!linked || id === "email") && (
									<button
										type="button"
										className="text-sm font-medium text-[var(--accent)] hover:underline disabled:opacity-50"
										aria-label={linked || editing ? action : `${action} ${label}`}
										disabled={busy || (!editing && (!enabled || !available?.has(id)))}
										onClick={() => {
											if (id === "email") {
												setEditingEmail(!editingEmail);
												setInvalid(false);
											} else start(id);
										}}
									>
										{action}
									</button>
								)}
							</div>
							{editing && emailForm}
						</div>
					);
				})}
			</div>
		);
	}

	return (
		<NeumorphCard className="p-6">
			<div
				dir={isRTL ? "rtl" : "ltr"}
				className="space-y-5 text-[var(--text-primary)]"
			>
				<p className="text-center leading-relaxed">
					{t(
						account
							? "settings.account.linkDescription"
							: "settings.account.description",
					)}
				</p>
				<div className="flex flex-col gap-3">
					{SIGN_IN_PROVIDERS.filter((id) => id !== "email").map((id) => {
						if (!visibleProvider(id)) return null;
						const { label, paths } = brands[id];
						return (
							<ProductButton
								key={id}
								variant="neutral"
								disabled={busy || !available?.has(id)}
								onClick={() => start(id)}
							>
								<svg
									aria-hidden="true"
									width="20"
									height="20"
									viewBox="0 0 24 24"
								>
									{paths.map(({ d, fill }) => (
										<path key={d} d={d} fill={fill} />
									))}
								</svg>
								{label}
							</ProductButton>
						);
					})}
				</div>
				<hr className="border-[var(--border)]" />
				{emailForm}
			</div>
		</NeumorphCard>
	);
}
