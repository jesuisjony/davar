import { destinationOpen } from "@davar/shared/destinations";
import { useCallback, useState } from "react";
import { ProductSignIn } from "../features/account/ProductSignIn";
import { useWebSession } from "../features/account/useWebSession";
import { AssembliesWorkspace } from "../features/assemblies/AssembliesWorkspace";
import { productControls } from "../features/product/controls";
import { useProductCapabilities } from "../hooks/useProductCapabilities";
import { useTranslation } from "../hooks/useTranslation";
import { webSession } from "../services/productApi";
import { AssembliesEntry } from "./AssembliesEntry";
export function ProductScreen({
	screen,
	language,
}: {
	screen: "assemblies";
	language: "en" | "es" | "he";
}) {
	const { capabilities } = useProductCapabilities();
	const { t } = useTranslation(language);
	const { account, ready: sessionReady, error: sessionError } = useWebSession();
	const setAccount = webSession.setAccount;
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const { button } = productControls(busy);
	const run = useCallback(async (action: () => Promise<void>) => {
		setBusy(true);
		setError("");
		try {
			await action();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Unavailable");
		} finally {
			setBusy(false);
		}
	}, []);
	const signIn = (
		<ProductSignIn
			language={language}
			account={account}
			busy={busy}
			run={run}
			onStatus={setError}
		/>
	);
	if (!destinationOpen(capabilities, screen)) {
		return (
			<main
				dir={language === "he" ? "rtl" : "ltr"}
				className="max-w-4xl mx-auto px-6 py-12 text-[var(--text-primary)]"
			>
				<h1 className="text-3xl font-semibold">{t("tabs.assemblies")}</h1>
				<p className="mt-4">{t("featureAvailability.assembliesUnavailable")}</p>
			</main>
		);
	}
	const content = (
		<main
			dir={language === "he" ? "rtl" : "ltr"}
			className="max-w-4xl mx-auto px-6 pb-24 space-y-5 text-[var(--text-primary)]"
		>
			<h1 className="text-3xl font-semibold">{t("tabs.assemblies")}</h1>
			{error || sessionError ? (
				<p role="status">{error || sessionError}</p>
			) : null}
			{account ? (
				<AssembliesWorkspace
					key={account.id}
					account={account}
					onAccount={setAccount}
					language={language}
				/>
			) : (
				signIn
			)}

			{account ? (
				<details>
					<summary>Linked identities</summary>
					<p>{account.providers.join(", ") || "Guest"}</p>
					{signIn}
				</details>
			) : null}
			{account
				? button(
						"Sign out",
						() =>
							void run(async () => {
								await webSession.logout();
							}),
					)
				: null}
		</main>
	);
	return (
		<AssembliesEntry
			language={language}
			account={account}
			onAccount={setAccount}
			sessionReady={sessionReady}
			sessionError={error || sessionError || ""}
			signIn={signIn}
		>
			{content}
		</AssembliesEntry>
	);
}
