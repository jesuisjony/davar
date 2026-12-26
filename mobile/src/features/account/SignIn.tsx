import { visibleProvider } from "@davar/shared/telegram";
import { CircleCheck } from "lucide-react-native";
import { authReturnUri } from "@davar/shared/authReturnUri";
import { Platform, Text, View } from "react-native";
import { useEffect, useState } from "react";
import Svg, { Path } from "react-native-svg";
import { brands, loadProviders, validEmail, resendLabel, watchResend, resendDeadline } from "@davar/shared/signIn";
import * as WebBrowser from "expo-web-browser";
import {
	SIGN_IN_PROVIDERS,
	type SignInProvider,
} from "@davar/shared/productContracts";
import { productApi, completeSignIn } from "./session";
import { useTranslation } from "@/src/i18n/useTranslation";
import { useProductCapabilities } from "../product/useProductCapabilities";
import { QuietButton } from "../assemblies/v2Ui";
import { Action, Card, Copy, Field, useProductStyle } from "../product/ui";
export function SignIn({
	disabled = false,
	linkedProviders,
	link = !!linkedProviders,
	telegramNotifications = false,
}: {
	disabled?: boolean;
	linkedProviders?: readonly SignInProvider[];
	link?: boolean;
	telegramNotifications?: boolean;
}) {
	const [deadline, setDeadline] = useState(0);
	const [seconds, setSeconds] = useState(0);
	useEffect(() => watchResend(deadline, setSeconds), [deadline]);
	const [editingEmail, setEditingEmail] = useState(false);
	const [email, setEmail] = useState("");
	const [status, setStatus] = useState("");
	const [pending, setPending] = useState(false);
	const busy = disabled || pending;
	const { capabilities } = useProductCapabilities();
	const { t, language } = useTranslation();
	const { colors, rtl } = useProductStyle();
	const [available, setAvailable] = useState<Set<SignInProvider>>();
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
	if (!enabled && !linkedProviders) {
		return (
			<Card>
				<Copy>{t("featureAvailability.signInUnavailable")}</Copy>
			</Card>
		);
	}
	async function start(provider: SignInProvider) {
		if (provider === "email" && !validEmail(email.trim())) {
			setStatus(t("settings.account.invalidEmail"));
			return;
		}
		if (!enabled || busy || (provider === "email" && seconds > 0)) return;
		if (provider === "email") setDeadline(0);
		setPending(true);
		setStatus("");
		try {
			const returnUri = authReturnUri(
				Platform.OS,
				Platform.OS === "web" ? globalThis.location.origin : undefined,
			);
			const result = await productApi.request<{
				authorization_url?: string;
				email_sent?: boolean;
			}>(`/auth/${provider}/start`, {
				method: "POST",
				public: !link,
				body: {
					return_uri: returnUri,
					...(provider === "email" && { email: email.trim(), language }),
					link,
					notification_consent: telegramNotifications,
				},
			});
			if (result.email_sent) {
				setSeconds(60);
				setDeadline(resendDeadline());
				return;
			}
			if (provider === "email") throw new Error(t("settings.account.unavailable"));
			if (result.authorization_url) {
				const auth = await WebBrowser.openAuthSessionAsync(
					result.authorization_url,
					returnUri,
				);
				if (auth.type === "success") {
					const code = new URL(auth.url).searchParams.get("code");
					if (!code) throw new Error(t("settings.account.missingCode"));
					await completeSignIn(code);
				}
			}
		} catch (error) {
			setStatus(
				error instanceof Error
					? error.message
					: t("settings.account.unavailable"),
			);
		} finally {
			setPending(false);
		}
	}
	function identity(provider: SignInProvider) {
		const linked = linkedProviders?.includes(provider);
		const label =
			provider === "email"
				? t("settings.account.emailLabel")
				: brands[provider].label;
		const editing = provider === "email" && editingEmail;
		const action = editing
			? t("settings.clearStorage.cancel")
			: linked
				? t("assemblies.v2.settings.changeEmail")
				: t("assemblies.v2.settings.connect");
		return (
			<View
				key={provider}
				style={{
					flexDirection: rtl ? "row-reverse" : "row",
					alignItems: "center",
					flexWrap: "wrap",
					gap: 10,
					minHeight: 44,
				}}
			>
				<View style={{ flexGrow: 1 }}>
					<Copy>{label}</Copy>
				</View>
				{linked && (
					<Text style={{ color: colors.textSecondary, fontSize: 13 }}>
						{t("assemblies.v2.settings.linked")}
					</Text>
				)}
				{(!linked || provider === "email") && (
					<QuietButton
						label={action}
						accessibilityLabel={linked || editing ? action : `${action} ${label}`}
						disabled={busy || (!editing && (!enabled || !available?.has(provider)))}
						onPress={() => {
							if (provider === "email") {
								setEditingEmail(!editingEmail);
								setStatus("");
							} else void start(provider);
						}}
					/>
				)}
			</View>
		);
	}
	return (
		<Card>
			{!telegramNotifications && !linkedProviders ? (
				<Copy>
					{t(
						link
							? "settings.account.linkDescription"
							: "settings.account.description",
					)}
				</Copy>
			) : null}
			{SIGN_IN_PROVIDERS.filter(visibleProvider).map((provider) => {
				if (linkedProviders) return identity(provider);
				if (
					provider === "email" ||
					(telegramNotifications && provider !== "telegram")
				)
					return null;
				const brand = brands[provider];
				return (
					<Action
						key={provider}
						label={
							telegramNotifications
								? t("settings.account.allowTelegram")
								: brand.label
						}
						variant="neutral"
						icon={
							<Svg
								width={20}
								height={20}
								viewBox="0 0 24 24"
								color={colors.textPrimary}
							>
								{brand.paths.map(({ d, fill }) => (
									<Path key={d} d={d} fill={fill} />
								))}
							</Svg>
						}
						disabled={busy || !available?.has(provider)}
						onPress={() => void start(provider)}
					/>
				);
			})}
			{!telegramNotifications && (!linkedProviders || editingEmail) ? (
				<>
					<View
						style={{
							height: 1,
							marginVertical: 6,
							backgroundColor: colors.border,
						}}
					/>
					<Field
						label={t("settings.account.emailLabel")}
						testID="sign-in-email"
						editable={!linkedProviders || !busy}
						placeholder={t("settings.account.emailPlaceholder")}
						keyboardType="email-address"
						autoComplete="email"
						autoCorrect={false}
						value={email}
						onChange={(value) => {
							setEmail(value);
							setDeadline(0);
							setSeconds(0);
							setStatus("");
						}}
					/>
					{deadline > 0 && (
						<View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
							<CircleCheck size={22} color="#26986c" />
							<View style={{ flex: 1 }}><Copy>{t("settings.account.emailSent")}</Copy></View>
						</View>
					)}
					<Action
						label={deadline ? resendLabel(language, seconds) : t("settings.account.emailAction")}
						variant="primary"
						disabled={!enabled || busy || seconds > 0 || available?.has("email") === false}
						onPress={() => void start("email")}
					/>
				</>
			) : null}
			{status ? (
				<View accessibilityLiveRegion="polite">
					<Copy>{status}</Copy>
				</View>
			) : null}
		</Card>
	);
}
