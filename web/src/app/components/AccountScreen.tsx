import { DeleteAccount } from "../features/account/DeleteAccount";
import { useWebSession } from "../features/account/useWebSession";
import { useCallback, useEffect, useState } from "react";
import { ProductSignIn } from "../features/account/ProductSignIn";
import { webSession } from "../services/productApi";
import { useTranslation } from "../hooks/useTranslation";
import { ResourcePage } from "./ResourcePage";
import { AccountSettings } from "./AccountSettings";
import type { SettingsScreenProps } from "./SettingsScreen";

export function AccountScreen({
	onBack,
	...props
}: SettingsScreenProps & { onBack: () => void }) {
	const { t } = useTranslation(props.language);
	const unavailable = t("settings.account.unavailable");
	const expiredMessage = t("settings.account.expiredLink");
	const { account, expiredLink, error: sessionError } = useWebSession();
	const [busy, setBusy] = useState(false);
	const [status, setStatus] = useState("");
	const run = useCallback(
		async (action: () => Promise<void>) => {
			setBusy(true);
			setStatus("");
			try {
				await action();
			} catch {
				setStatus(unavailable);
			} finally {
				setBusy(false);
			}
		},
		[unavailable],
	);
	useEffect(() => {
		if (expiredLink) setStatus(expiredMessage);
		else if (sessionError) setStatus(unavailable);
	}, [expiredLink, sessionError, unavailable, expiredMessage]);
	const actionClass =
		"min-h-11 rounded-full border border-[var(--primary)] px-5 py-3 disabled:opacity-50";
	return (
		<ResourcePage
			language={props.language}
			onBack={onBack}
			title={t(account ? "settings.account.title" : "settings.account.signIn")}
		>
			<ProductSignIn
				language={props.language}
				account={account}
				busy={busy}
				run={run}
				onStatus={setStatus}
			/>
			{status ? <p role="status">{status}</p> : null}
			{account ? (
				<>
					<AccountSettings {...props} />
					<button
						type="button"
						disabled={busy}
						className={actionClass}
						onClick={() =>
							void run(async () => {
								await webSession.logout();
							})
						}
					>
						{t("settings.account.signOut")}
					</button>
					<DeleteAccount
						key={account.id}
						language={props.language}
						disabled={busy}
					/>
				</>
			) : null}
		</ResourcePage>
	);
}
