import { ProductApiError } from "@davar/shared/productClient";
import { useId, useRef, useState } from "react";
import { type AppLanguage, useTranslation } from "../../hooks/useTranslation";
import { webSession } from "../../services/productApi";
import { ProductButton } from "../product/controls";

export function DeleteAccount({
	language,
	disabled,
}: {
	language: AppLanguage;
	disabled: boolean;
}) {
	const { t } = useTranslation(language);
	const dialog = useRef<HTMLDialogElement>(null);
	const description = useId();
	const [state, setState] = useState<"idle" | "deleting" | "leader" | "failed">(
		"idle",
	);
	const busy = state === "deleting";
	const label = t("settings.account.deleteAccount");

	async function confirm() {
		setState("deleting");
		try {
			await webSession.deleteAccount();
		} catch (error) {
			setState(
				error instanceof ProductApiError && error.code === "assembly_leader"
					? "leader"
					: "failed",
			);
		}
	}

	return (
		<div>
			<button
				type="button"
				disabled={disabled}
				className="min-h-11 px-5 text-[var(--destructive)]"
				onClick={() => {
					setState("idle");
					dialog.current?.showModal();
				}}
			>
				{label}
			</button>
			<dialog
				ref={dialog}
				aria-label={label}
				aria-describedby={description}
				onCancel={(event) => {
					if (busy) event.preventDefault();
				}}
				className="m-auto max-w-md space-y-5 rounded-3xl bg-[var(--neomorph-bg)] p-6 text-[var(--text-primary)] shadow-xl backdrop:bg-black/40"
			>
				<h2 className="text-lg font-semibold">{label}</h2>
				<p id={description}>{t("settings.account.deleteConfirmation")}</p>
				{state === "failed" || state === "leader" ? (
					<p role="alert">
						{t(
							state === "leader"
								? "settings.account.deleteLeader"
								: "settings.account.deleteFailed",
						)}
					</p>
				) : null}
				<div className="flex flex-wrap justify-end gap-3">
					<ProductButton
						disabled={busy}
						onClick={() => dialog.current?.close()}
					>
						{t("settings.account.deleteCancel")}
					</ProductButton>
					<button
						type="button"
						disabled={busy || state === "leader"}
						onClick={confirm}
						className="rounded-full bg-[var(--destructive)] px-5 py-3 text-white disabled:opacity-50"
					>
						{label}
					</button>
				</div>
			</dialog>
		</div>
	);
}
