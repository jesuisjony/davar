import { Check, Copy } from "lucide-react";
import { useCopyText } from "../hooks/useCopyText";
import { type AppLanguage, useTranslation } from "../hooks/useTranslation";
import { mcpServerUrl } from "../services/productApi";
import { ResourcePage } from "./ResourcePage";

const copyButtonClass =
	"inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl bg-[var(--accent-deep)] px-5 text-[15px] font-medium text-white dark:text-[var(--background)] hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-deep)]";

export function ConnectScreen({
	language,
	onBack,
}: {
	language: AppLanguage;
	onBack: () => void;
}) {
	const { t } = useTranslation(language);
	const serverUrl = mcpServerUrl();
	const { copied, copy } = useCopyText(serverUrl);
	const clients = [
		{ name: "Claude", steps: t("connect.claude") },
		{ name: "Grok", steps: t("connect.grok") },
	] as const;

	return (
		<ResourcePage
			flat
			title={t("connect.title")}
			lede={t("connect.intro")}
			language={language}
			onBack={onBack}
		>
			<section className="flex flex-col gap-3 pb-8">
				<div className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 sm:flex-row sm:items-center">
					<code
						dir="ltr"
						className="min-w-0 flex-1 select-all break-all text-left font-mono text-sm text-[var(--text-primary)]"
					>
						{serverUrl}
					</code>
					<button type="button" className={copyButtonClass} onClick={copy}>
						{copied ? (
							<Check size={16} aria-hidden="true" />
						) : (
							<Copy size={16} aria-hidden="true" />
						)}
						{copied ? t("connect.copied") : t("connect.copy")}
					</button>
				</div>
				<p className="text-[13px] text-[var(--text-secondary)]">
					{t("connect.manual")}
				</p>
			</section>

			<section className="border-t border-[var(--border)]">
				{clients.map((client) => (
					<div
						key={client.name}
						className="border-b border-[var(--border)] py-[18px]"
					>
						<p className="text-xs font-medium text-[var(--text-secondary)]">
							{client.name}
						</p>
						<p className="mt-1 text-[15px] text-[var(--text-primary)]">
							{client.steps}
						</p>
					</div>
				))}
				<p className="py-[18px] text-[15px] text-[var(--text-primary)]">
					{t("connect.save")}
				</p>
			</section>

			<section className="pt-6 pb-8">
				<h2 className="pb-2.5 text-[11px] font-semibold text-[var(--text-secondary)] ltr:tracking-wide ltr:uppercase">
					{t("connect.try")}
				</h2>
				<p className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 text-[15px] text-[var(--text-primary)]">
					{t("connect.question")}
				</p>
			</section>

			<div className="h-px bg-[var(--border)]" />
			<p className="pt-6 text-sm leading-relaxed text-[var(--text-secondary)]">
				{t("connect.notice")}
			</p>
		</ResourcePage>
	);
}
