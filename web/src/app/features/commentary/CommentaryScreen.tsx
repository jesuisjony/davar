import {
	awaiting,
	chatFailure,
	contextLabel,
	starterQuestions,
} from "@davar/shared/commentaryChat";
import { askQuestion } from "@davar/shared/commentaryRequests";
import { destinationOpen } from "@davar/shared/destinations";
import type { ProductCapabilities } from "@davar/shared/productCapabilities";
import type {
	Account,
	CommentaryContext,
	ProviderConnection,
} from "@davar/shared/productContracts";
import { BookOpen, KeyRound, Sparkles } from "lucide-react";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import {
	capabilitiesStore,
	useProductCapabilities,
} from "../../hooks/useProductCapabilities";
import { type AppLanguage, useTranslation } from "../../hooks/useTranslation";
import { acceptSessionToken, productApi } from "../../services/productApi";
import { ProductSignIn } from "../account/ProductSignIn";
import { useWebSession } from "../account/useWebSession";
import { productControls } from "../product/controls";
import { CommentaryArticles, useArticleShelf } from "./CommentaryArticles";
import { ChatPanel, QuotaNotice, useChat } from "./CommentaryChat";
import { type MenuItem, Sheet } from "./CommentaryOverlays";

type Run = (action: () => Promise<void>) => Promise<void>;

type CommentaryProps = {
	language?: AppLanguage;
	account: Account | null;
	context?: CommentaryContext | null;
};

function useSettledCapabilities() {
	const { capabilities, ready } = useProductCapabilities();
	const [settled, setSettled] = useState({ capabilities, ready });
	if (ready && settled.capabilities !== capabilities)
		setSettled({ capabilities, ready });
	return ready ? { capabilities, ready } : settled;
}

export function CommentaryScreen(props: Omit<CommentaryProps, "account">) {
	const { account } = useWebSession();
	const { capabilities } = useSettledCapabilities();
	const { t } = useTranslation(props.language ?? "en");
	if (!destinationOpen(capabilities, "commentary"))
		return (
			<main
				dir={props.language === "he" ? "rtl" : "ltr"}
				className="mx-auto max-w-[44rem] py-12 text-[var(--text-primary)]"
			>
				<h1 className="text-[26px] font-semibold">{t("tabs.commentary")}</h1>
				<p className="mt-3 text-[var(--text-secondary)]">
					{t("featureAvailability.commentaryUnavailable")}
				</p>
			</main>
		);
	return <Commentary {...props} account={account} />;
}

export function Commentary({
	language = "en",
	account,
	context: initialContext,
}: CommentaryProps) {
	const { capabilities, ready } = useSettledCapabilities();
	const { t } = useTranslation(language);
	const unavailable = t("commentaryChat.unavailable");
	const [activity, setActivity] = useState({ busy: false, error: "" });
	const run = useCallback<Run>(
		async (action) => {
			setActivity({ busy: true, error: "" });
			let error = "";
			try {
				await action();
			} catch (failure) {
				error = failure instanceof Error ? failure.message : unavailable;
			}
			setActivity({ busy: false, error });
		},
		[unavailable],
	);
	const report = useCallback(
		(error: string) => setActivity((now) => ({ ...now, error })),
		[],
	);
	const owner = account?.id ?? null;
	const [session, setSession] = useState({ owner, epoch: 0 });
	if (owner !== session.owner)
		setSession({
			owner,
			epoch: session.owner === null ? session.epoch : session.epoch + 1,
		});
	const [context, setContext] = useState(initialContext);
	const [chosenMode, setMode] = useState<"chat" | "articles">("chat");
	const mode = capabilities.ai.available ? chosenMode : "articles";
	const library = useArticleShelf(run, ready && mode === "articles");
	const { setArticle } = library;
	useEffect(() => {
		if (!owner) setArticle(null);
	}, [owner, setArticle]);
	return (
		<main
			dir={language === "he" ? "rtl" : "ltr"}
			className="text-[var(--text-primary)]"
		>
			{activity.error ? (
				<p
					role="status"
					className="pb-2 text-center text-[13px] text-[var(--text-secondary)]"
				>
					{activity.error}
				</p>
			) : null}
			<Workspace
				key={session.epoch}
				language={language}
				account={account}
				context={context}
				clearContext={() => setContext(null)}
				capabilities={capabilities}
				busy={activity.busy}
				run={run}
				onError={report}
				mode={mode}
				onMode={(next) => {
					setMode(next);
					setArticle(null);
				}}
				articles={
					<CommentaryArticles
						language={language}
						busy={activity.busy}
						run={run}
						library={library}
						onBack={
							capabilities.ai.available ? () => setMode("chat") : undefined
						}
					/>
				}
			/>
		</main>
	);
}

async function providerConnections() {
	return (
		await productApi.request<{ connections: ProviderConnection[] }>(
			"/provider_connections",
		)
	).connections;
}

function ProviderSheet({
	language,
	open,
	onClose,
	busy,
	run,
	providers,
	connections,
	setConnections,
}: {
	language: AppLanguage;
	open: boolean;
	onClose: () => void;
	busy: boolean;
	run: Run;
	providers: string[];
	connections: ProviderConnection[];
	setConnections: (connections: ProviderConnection[]) => void;
}) {
	const { t } = useTranslation(language);
	const { field, button } = productControls(busy);
	const [provider, setProvider] = useState(providers[0] ?? "");
	const [credential, setCredential] = useState("");
	const [model, setModel] = useState("");
	const chosen = providers.includes(provider) ? provider : (providers[0] ?? "");
	return (
		<Sheet
			open={open}
			title={t("commentaryChat.connectAi")}
			closeLabel={t("commentaryChat.close")}
			onClose={onClose}
		>
			{connections.length ? (
				<ul className="space-y-1">
					{connections.map((connection) => (
						<li key={connection.id} className="flex items-center gap-3 text-sm">
							<span className="flex-1">
								{connection.provider} · {connection.model}
							</span>
							{button(
								t("featureAvailability.disconnect"),
								() =>
									void run(async () => {
										await productApi.request(
											`/provider_connections/${connection.id}`,
											{ method: "DELETE" },
										);
										setConnections(
											connections.filter((c) => c.id !== connection.id),
										);
										void capabilitiesStore.refresh();
									}),
							)}
						</li>
					))}
				</ul>
			) : null}
			<p className="text-[13px] text-[var(--text-secondary)]">
				{t("featureAvailability.providerApiNotice")}
			</p>
			<label className="flex flex-col gap-2">
				{t("featureAvailability.aiProvider")}
				<select
					aria-label={t("featureAvailability.aiProvider")}
					value={chosen}
					onChange={(event) => setProvider(event.target.value)}
					className="rounded-xl border border-[var(--neomorph-border)] bg-[var(--neomorph-bg)] p-3"
				>
					{providers.map((p) => (
						<option key={p}>{p}</option>
					))}
				</select>
			</label>
			{field(t("featureAvailability.apiKey"), credential, setCredential, {
				type: "password",
			})}
			{field(t("featureAvailability.modelId"), model, setModel)}
			{productControls(
				busy || !chosen || !credential.trim() || !model.trim(),
			).button(
				t("featureAvailability.connectProvider"),
				() =>
					void run(async () => {
						await productApi.request("/provider_connections", {
							method: "POST",
							body: { provider: chosen, credential, model },
						});
						setCredential("");
						void capabilitiesStore.refresh();
						setConnections(await providerConnections());
					}),
			)}
		</Sheet>
	);
}

function Workspace({
	language,
	account,
	context,
	clearContext,
	capabilities,
	busy,
	run,
	onError,
	mode,
	onMode,
	articles,
}: {
	language: AppLanguage;
	account: Account | null;
	context?: CommentaryContext | null;
	clearContext: () => void;
	capabilities: ProductCapabilities;
	busy: boolean;
	run: Run;
	onError: (error: string) => void;
	mode: "chat" | "articles";
	onMode: (mode: "chat" | "articles") => void;
	articles: ReactNode;
}) {
	const { t } = useTranslation(language);
	const chat = useChat();
	const [prompt, setPrompt] = useState("");
	const [sheet, setSheet] = useState<"signIn" | "providers" | null>(null);
	const [connections, setConnections] = useState<ProviderConnection[]>([]);
	const request = useRef<AbortController | null>(null);
	const canConnect =
		capabilities.flags.ai_provider_connections &&
		capabilities.ai.providers.length > 0;
	const registered = !!account?.providers?.length;
	const accountId = account?.id;
	useEffect(() => {
		if (!accountId || !canConnect) return;
		let active = true;
		providerConnections()
			.then((found) => {
				if (active) setConnections(found);
			})
			.catch((error) => {
				if (active) onError(error.message);
			});
		return () => {
			active = false;
		};
	}, [accountId, canConnect, onError]);
	useEffect(() => () => request.current?.abort(), []);
	const connected = connections.find((c) =>
		capabilities.ai.providers.includes(c.provider),
	);
	const connect = canConnect
		? {
				label: t("commentaryChat.connectAi"),
				onSelect: () => setSheet(registered ? "providers" : "signIn"),
			}
		: null;
	const send = async (question: string, replace: boolean) => {
		const content = question.trim();
		if (!content) return;
		const requestId = crypto.randomUUID();
		const conversationId = chat.latest().conversation?.id;
		const controller = new AbortController();
		request.current = controller;
		chat.dispatch({ type: "sent", requestId, question: content, replace });
		setPrompt("");
		try {
			if (!account && !productApi.authenticated()) {
				const guest = await productApi.request<{ token: string }>(
					"/auth/guest",
					{
						method: "POST",
						public: true,
					},
				);
				await acceptSessionToken(guest.token);
			}
			const conversation = await askQuestion(
				productApi,
				{
					conversationId,
					content,
					context,
					requestId,
					locale: language,
					replaceLast: replace,
				},
				(text) => chat.dispatch({ type: "delta", requestId, text }),
				controller.signal,
			);
			chat.dispatch({ type: "answered", requestId, conversation });
		} catch (failure) {
			if (!awaiting(chat.latest(), requestId)) return;
			const reason = chatFailure(failure);
			chat.dispatch({ type: "failed", requestId, failure: reason });
			if (reason === "unavailable") void capabilitiesStore.refresh();
		}
	};
	const stop = () => {
		const reply = chat.latest().reply;
		if (reply.kind === "waiting") {
			request.current?.abort();
			if (!prompt.trim()) setPrompt(reply.question);
		}
		chat.dispatch({ type: "stopped" });
	};
	const menu: MenuItem[] = [
		{
			label: t("featureAvailability.articles"),
			icon: BookOpen,
			onSelect: () => onMode("articles"),
		},
		...(connect ? [{ ...connect, icon: KeyRound }] : []),
	];
	const sheets = (
		<>
			<Sheet
				open={sheet === "signIn"}
				title={t("commentaryChat.signInTitle")}
				closeLabel={t("commentaryChat.close")}
				onClose={() => setSheet(null)}
			>
				<ProductSignIn
					language={language}
					account={account}
					busy={busy}
					run={run}
					onStatus={onError}
				/>
			</Sheet>
			{canConnect && registered ? (
				<ProviderSheet
					language={language}
					open={sheet === "providers"}
					onClose={() => setSheet(null)}
					busy={busy}
					run={run}
					providers={capabilities.ai.providers}
					connections={connections}
					setConnections={setConnections}
				/>
			) : null}
		</>
	);
	if (mode === "articles")
		return (
			<>
				{articles}
				{connect && !capabilities.ai.available ? (
					<div className="mx-auto flex max-w-[44rem] justify-center pb-10">
						<button
							type="button"
							aria-haspopup="dialog"
							onClick={connect.onSelect}
							className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold text-[var(--accent-deep)] dark:text-[var(--accent)] hover:bg-[var(--accent-glow)]"
						>
							<Sparkles size={14} aria-hidden="true" />
							{connect.label}
						</button>
					</div>
				) : null}
				{sheets}
			</>
		);
	return (
		<>
			<ChatPanel
				language={language}
				chat={chat}
				busy={busy}
				run={run}
				accountId={accountId}
				context={context}
				clearContext={clearContext}
				contextLabel={contextLabel(context, language)}
				prompt={prompt}
				setPrompt={setPrompt}
				note={
					connected
						? t("featureAvailability.providerAi", {
								provider: connected.provider,
							})
						: undefined
				}
				starters={starterQuestions(context, language)}
				onSend={(question, replace) => void send(question, replace)}
				onStop={stop}
				onReadArticles={() => onMode("articles")}
				menu={menu}
				quota={
					<QuotaNotice
						language={language}
						onReadArticles={() => onMode("articles")}
						action={connect}
					/>
				}
			/>
			{sheets}
		</>
	);
}
