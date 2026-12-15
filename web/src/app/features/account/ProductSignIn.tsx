import {
	type Account,
	SIGN_IN_PROVIDERS,
	type SignInProvider,
} from "@davar/shared/productContracts";
import { brands, loadProviders, validEmail } from "@davar/shared/signIn";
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
}: {
	language: AppLanguage;
	account: Account | null;
	busy: boolean;
	run: (action: () => Promise<void>) => Promise<void>;
	onEmailSent?: () => void;
	onStatus: (message: string) => void;
}) {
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

	if (!enabled) {
		return (
			<NeumorphCard className="p-6">
				<p>{t("featureAvailability.signInUnavailable")}</p>
			</NeumorphCard>
		);
	}

	const emailDisabled = busy || available?.has("email") === false;

	function start(provider: SignInProvider) {
		if (provider === "email" && emailDisabled) return;
		if (provider === "email" && !validEmail(email.trim())) {
			onStatus("");
			setInvalid(true);
			return;
		}
		setInvalid(false);
		void run(async () => {
			const result = await productApi.request<{ authorization_url: string }>(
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
				onEmailSent?.();
				onStatus(t("settings.account.emailSent"));
			} else window.location.assign(result.authorization_url);
		});
	}

	const { field } = productControls(busy);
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
					<ProductButton
						type="submit"
						variant="primary"
						disabled={emailDisabled}
					>
						{t("settings.account.emailAction")}
					</ProductButton>
				</form>
			</div>
		</NeumorphCard>
	);
}
