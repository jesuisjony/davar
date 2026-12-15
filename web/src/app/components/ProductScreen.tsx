import { assembliesAccess } from "@davar/shared/destinations";
import { useCallback, useEffect, useState } from "react";
import { ProductSignIn } from "../features/account/ProductSignIn";
import { useWebSession } from "../features/account/useWebSession";
import { AssembliesWorkspace } from "../features/assemblies/AssembliesWorkspace";
import { productControls } from "../features/product/controls";
import { useProductCapabilities } from "../hooks/useProductCapabilities";
import { useTranslation } from "../hooks/useTranslation";
import { webSession } from "../services/productApi";
import {
	rememberEmailInvitation,
	restoreEmailInvitation,
} from "../utils/assembliesEntryStorage";
import { AssembliesEntry } from "./AssembliesEntry";
export function ProductScreen({
	language,
}: {
	screen: "assemblies";
	language: "en" | "es" | "he";
}) {
	const { capabilities, ready } = useProductCapabilities();
	const { t } = useTranslation(language);
	const {
		account,
		ready: sessionReady,
		error: sessionError,
		callback,
		expiredLink,
	} = useWebSession();
	const [restored, setRestored] = useState(!callback);
	useEffect(() => {
		if (callback) {
			restoreEmailInvitation();
			setRestored(true);
		}
	}, [callback]);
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
			onEmailSent={rememberEmailInvitation}
		/>
	);
	if (!restored || (callback && !sessionReady)) return null;
	if (assembliesAccess(capabilities, ready) !== "open") return null;
	const content = (
		<main
			dir={language === "he" ? "rtl" : "ltr"}
			className="max-w-[1160px] mx-auto px-6 sm:px-10 pb-24 space-y-6 text-[var(--text-primary)]"
		>
			{!account ? (
				<h1 className="qahal-title">{t("tabs.assemblies")}</h1>
			) : null}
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
				<div className="pt-6 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-4 text-sm text-[var(--text-secondary)]">
					<details>
						<summary className="cursor-pointer">Linked identities</summary>
						<div className="mt-3 space-y-2">
							<p>{account.providers.join(", ") || "Guest"}</p>
							{signIn}
						</div>
					</details>
					{button(
						"Sign out",
						() =>
							void run(async () => {
								await webSession.logout();
							}),
					)}
				</div>
			) : null}
		</main>
	);
	return (
		<AssembliesEntry
			language={language}
			account={account}
			onAccount={setAccount}
			sessionReady={sessionReady}
			expiredLink={expiredLink}
			sessionError={
				error ||
				(expiredLink ? t("settings.account.expiredLink") : sessionError) ||
				""
			}
			signIn={signIn}
		>
			{content}
		</AssembliesEntry>
	);
}
