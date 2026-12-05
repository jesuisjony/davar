import {
	type ChatEvent,
	type ChatState,
	type ConversationSummary,
	chatReducer,
	citedMarkdown,
	conversationSummaries,
	idleChat,
	pendingQuestion,
	type Reply,
	replyInProgress,
	retryQuestion,
	type Starter,
	visibleContent,
} from "@davar/shared/commentaryChat";
import { commentaryCitationLabel } from "@davar/shared/commentaryCitations";
import type { ChatMessage, Conversation } from "@davar/shared/productContracts";
import {
	ArrowDown,
	ArrowUp,
	Check,
	Copy,
	Eraser,
	History,
	Lock,
	type LucideIcon,
	Plus,
	RefreshCw,
	Sparkles,
	Square,
	Trash2,
} from "lucide-react";
import {
	type ReactNode,
	type RefObject,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { type AppLanguage, useTranslation } from "../../hooks/useTranslation";
import { productApi } from "../../services/productApi";

type Translate = ReturnType<typeof useTranslation>["t"];

export type Chat = {
	state: ChatState;
	dispatch: (event: ChatEvent) => void;
	latest: () => ChatState;
};

const focusRing =
	"focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-deep)]";
const iconButton = `inline-flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--muted)] disabled:opacity-50 ${focusRing}`;
const textButton = `inline-flex items-center gap-2 rounded-full border border-[var(--neomorph-border)] bg-[var(--background)] px-4 py-2 text-[13px] font-semibold text-[var(--accent-deep)] disabled:opacity-50 ${focusRing}`;
const card =
	"rounded-xl border border-[var(--neomorph-border)] bg-[var(--surface-elevated)]";
const sourceChip = `inline-flex max-w-full rounded-full border border-[var(--neomorph-border)] bg-[var(--background)] px-2.5 py-1.5 text-[11px] font-semibold leading-snug text-[var(--copper-base)] break-words ${focusRing}`;
const inlineChip = `mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-[var(--neomorph-border)] bg-[var(--background)] px-1 align-super text-[10px] font-semibold leading-none text-[var(--copper-base)] no-underline ${focusRing}`;
const revealDelay = 30;

export function useChat(): Chat {
	const latest = useRef(idleChat);
	const [state, setState] = useState(idleChat);
	const dispatch = useCallback((event: ChatEvent) => {
		latest.current = chatReducer(latest.current, event);
		setState(latest.current);
	}, []);
	useEffect(() => {
		if (state.reply.kind !== "revealing") return;
		const timer = setTimeout(() => dispatch({ type: "revealed" }), revealDelay);
		return () => clearTimeout(timer);
	}, [state.reply, dispatch]);
	return { state, dispatch, latest: useCallback(() => latest.current, []) };
}

function IconButton({
	label,
	icon: Icon,
	onClick,
	disabled,
	className = "",
	expanded,
}: {
	label: string;
	icon: LucideIcon;
	onClick: () => void;
	disabled?: boolean;
	className?: string;
	expanded?: boolean;
}) {
	return (
		<button
			type="button"
			aria-label={label}
			title={label}
			aria-expanded={expanded}
			disabled={disabled}
			onClick={onClick}
			className={`${iconButton} ${className}`}
		>
			<Icon size={20} strokeWidth={1.7} aria-hidden="true" />
		</button>
	);
}

export function ChatEmptyState({
	language,
	accessLabel,
	starters,
	onStarter,
}: {
	language: AppLanguage;
	accessLabel: string;
	starters: Starter[];
	onStarter: (question: string) => void;
}) {
	const { t } = useTranslation(language);
	return (
		<div className="space-y-4">
			<h2 className="text-[28px] font-semibold leading-tight">
				{t("commentaryChat.title")}
			</h2>
			<p className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-glow)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-deep)]">
				<Sparkles size={14} aria-hidden="true" />
				{accessLabel}
			</p>
			<ul className="flex flex-wrap gap-2.5">
				{starters.map(({ key, params }) => {
					const question = t(key, params);
					return (
						<li key={key}>
							<button
								type="button"
								onClick={() => onStarter(question)}
								className={`rounded-full border border-[var(--neomorph-border)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-start text-[13px] font-semibold text-[var(--accent-deep)] ${focusRing}`}
							>
								{question}
							</button>
						</li>
					);
				})}
			</ul>
		</div>
	);
}

export function Composer({
	language,
	value,
	onChange,
	placeholder,
	inputRef,
	reply,
	onSend,
	onStop,
	disabled = false,
}: {
	language: AppLanguage;
	value: string;
	onChange: (value: string) => void;
	placeholder: string;
	inputRef: RefObject<HTMLTextAreaElement | null>;
	reply?: Reply;
	onSend?: () => void;
	onStop?: () => void;
	disabled?: boolean;
}) {
	const { t } = useTranslation(language);
	const inProgress = !!reply && replyInProgress(reply);
	const canSend = !disabled && !!value.trim() && !inProgress;
	useLayoutEffect(() => {
		const field = inputRef.current;
		if (!field) return;
		field.style.height = "auto";
		if (value) field.style.height = `${Math.min(field.scrollHeight, 160)}px`;
	}, [value, inputRef]);
	return (
		<div className="flex items-end gap-2 border-t border-[var(--neomorph-border)] pt-3">
			<textarea
				ref={inputRef}
				aria-label={t("commentaryChat.composerLabel")}
				placeholder={placeholder}
				rows={1}
				value={value}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={(event) => {
					if (
						!onSend ||
						event.key !== "Enter" ||
						event.shiftKey ||
						event.nativeEvent.isComposing
					)
						return;
					event.preventDefault();
					if (canSend) onSend();
				}}
				className={`max-h-40 min-h-11 flex-1 resize-none rounded-[22px] border border-transparent bg-[var(--surface-elevated)] px-4 py-2.5 text-sm leading-6 text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus-visible:border-[var(--accent)] focus-visible:outline-none`}
			/>
			{onSend ? (
				<button
					type="button"
					aria-label={t(
						inProgress ? "commentaryChat.stop" : "commentaryChat.send",
					)}
					title={t(inProgress ? "commentaryChat.stop" : "commentaryChat.send")}
					disabled={!inProgress && !canSend}
					onClick={inProgress ? onStop : onSend}
					className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-foreground)] disabled:bg-[var(--muted)] disabled:text-[var(--text-secondary)] ${focusRing}`}
				>
					{inProgress ? (
						<Square size={16} fill="currentColor" aria-hidden="true" />
					) : (
						<ArrowUp size={20} aria-hidden="true" />
					)}
				</button>
			) : null}
		</div>
	);
}

function UserBubble({ text, you }: { text: string; you: string }) {
	return (
		<div className="flex justify-end">
			<p
				dir="auto"
				className="max-w-[85%] whitespace-pre-wrap break-words rounded-[18px] bg-[var(--accent)] px-3.5 py-2.5 text-sm font-medium text-[var(--accent-foreground)]"
			>
				<span className="sr-only">{you}: </span>
				{text}
			</p>
		</div>
	);
}

function Typing({ label }: { label: string }) {
	return (
		<div className="flex">
			<div className={`${card} flex items-center gap-1.5 px-4 py-3.5`}>
				<span className="sr-only">{label}</span>
				{[0, 150, 300].map((delay) => (
					<span
						key={delay}
						aria-hidden="true"
						className="size-1.5 rounded-full bg-[var(--accent-deep)] motion-safe:animate-bounce"
						style={{ animationDelay: `${delay}ms` }}
					/>
				))}
			</div>
		</div>
	);
}

function CopyButton({ text, t }: { text: string; t: Translate }) {
	const [copied, setCopied] = useState(false);
	useEffect(() => {
		if (!copied) return;
		const timer = setTimeout(() => setCopied(false), 2000);
		return () => clearTimeout(timer);
	}, [copied]);
	return (
		<IconButton
			label={t(copied ? "commentaryChat.copied" : "commentaryChat.copy")}
			icon={copied ? Check : Copy}
			onClick={() =>
				void navigator.clipboard?.writeText(text).then(() => setCopied(true))
			}
		/>
	);
}

function Answer({
	message,
	reply,
	t,
	onRetry,
}: {
	message: ChatMessage;
	reply: Reply;
	t: Translate;
	onRetry?: () => void;
}) {
	const settled = !(
		reply.kind === "revealing" && reply.messageId === message.id
	);
	const citations = message.citations ?? [];
	if (message.state === "pending")
		return <Typing label={t("commentaryChat.writing")} />;
	return (
		<article
			aria-label={t("commentaryChat.davar")}
			className={`${card} space-y-3 p-3.5 sm:p-[18px]`}
		>
			{message.state === "failed" ? (
				<p className="text-sm text-[var(--text-secondary)]">
					{t("commentaryChat.answerFailed")}
				</p>
			) : (
				<div
					dir="auto"
					className="space-y-3 break-words text-sm leading-relaxed [&_ol]:list-decimal [&_ol]:ps-5 [&_ul]:list-disc [&_ul]:ps-5"
				>
					<ReactMarkdown
						remarkPlugins={[remarkGfm]}
						components={{
							a: ({ href, title, children }) => {
								if (title !== "citation")
									return (
										<a
											href={href}
											target="_blank"
											rel="noreferrer"
											className={`underline underline-offset-2 ${focusRing}`}
										>
											{children}
										</a>
									);
								const number = String(children);
								const citation = citations[Number(number) - 1];
								const label = t("commentaryChat.citation", {
									number,
									label: citation
										? commentaryCitationLabel(citation)
										: (href ?? ""),
								});
								return (
									<a
										href={href}
										target="_blank"
										rel="noreferrer"
										aria-label={label}
										title={label}
										className={inlineChip}
									>
										{children}
									</a>
								);
							},
						}}
					>
						{citedMarkdown({
							content: visibleContent(reply, message),
							citations: message.citations,
						})}
					</ReactMarkdown>
				</div>
			)}
			{settled && citations.length ? (
				<ol
					aria-label={t("commentaryChat.sources")}
					className="flex flex-wrap gap-1.5"
				>
					{citations.map((citation, index) => (
						<li
							key={`${citation.source_url} ${commentaryCitationLabel(citation)}`}
							className="max-w-full"
						>
							<a
								dir="auto"
								className={sourceChip}
								href={citation.source_url}
								target="_blank"
								rel="noreferrer"
							>
								{`[${index + 1}] ${commentaryCitationLabel(citation)}`}
							</a>
						</li>
					))}
				</ol>
			) : null}
			{settled ? (
				<div className="-mb-2 -ms-2 flex">
					{message.state === "complete" ? (
						<CopyButton text={message.content} t={t} />
					) : null}
					{onRetry ? (
						<IconButton
							label={t("common.retry")}
							icon={RefreshCw}
							onClick={onRetry}
						/>
					) : null}
				</div>
			) : null}
		</article>
	);
}

function Failure({
	reply,
	t,
	canRetry,
	onRetry,
	quota,
}: {
	reply: Extract<Reply, { kind: "failed" }>;
	t: Translate;
	canRetry: boolean;
	onRetry: () => void;
	quota: ReactNode;
}) {
	if (reply.failure === "quota") return quota;
	return (
		<div
			role="alert"
			className={`${card} flex flex-wrap items-center gap-3 p-3.5`}
		>
			<p className="flex-1 text-sm">
				{t(
					reply.failure === "rate_limited"
						? "commentaryChat.rateLimited"
						: "featureAvailability.aiUnavailable",
				)}
			</p>
			<button
				type="button"
				disabled={!canRetry}
				onClick={onRetry}
				className={textButton}
			>
				<RefreshCw size={16} aria-hidden="true" />
				{t("common.retry")}
			</button>
		</div>
	);
}

export function QuotaNotice({
	language,
	onReadArticles,
	connect,
}: {
	language: AppLanguage;
	onReadArticles: () => void;
	connect: ReactNode;
}) {
	const { t } = useTranslation(language);
	return (
		<div className={`${card} flex flex-col items-center gap-3 p-5 text-center`}>
			<span className="flex size-14 items-center justify-center rounded-full bg-[var(--accent-glow)] text-[var(--accent-deep)]">
				<Lock size={24} aria-hidden="true" />
			</span>
			<h3 className="text-[22px] font-semibold leading-tight">
				{t("commentaryChat.quotaTitle")}
			</h3>
			<p className="text-sm text-[var(--text-secondary)]">
				{t("commentaryChat.quotaArticles")}
				{connect ? ` ${t("commentaryChat.quotaConnect")}` : ""}
			</p>
			<div className="flex flex-wrap justify-center gap-2">
				<button type="button" onClick={onReadArticles} className={textButton}>
					{t("commentaryChat.readArticles")}
				</button>
			</div>
			{connect}
		</div>
	);
}

export function ChatPanel({
	language,
	chat,
	busy,
	run,
	prompt,
	setPrompt,
	accessLabel,
	starters,
	onSend,
	quota,
}: {
	language: AppLanguage;
	chat: Chat;
	busy: boolean;
	run: (action: () => Promise<void>) => Promise<void>;
	prompt: string;
	setPrompt: (prompt: string) => void;
	accessLabel: string;
	starters: Starter[];
	onSend: (question: string) => void;
	quota: ReactNode;
}) {
	const { t } = useTranslation(language);
	const { state, dispatch } = chat;
	const { conversation, reply } = state;
	const [history, setHistory] = useState<ConversationSummary[] | null>(null);
	const [historyOpen, setHistoryOpen] = useState(false);
	const [atBottom, setAtBottom] = useState(true);
	const scroller = useRef<HTMLDivElement>(null);
	const input = useRef<HTMLTextAreaElement>(null);
	const pending = pendingQuestion(reply);
	const inProgress = replyInProgress(reply);
	const loadHistory = useCallback(async () => {
		setHistory(
			conversationSummaries(
				await productApi.request<unknown>("/conversations"),
			),
		);
	}, []);
	useEffect(() => {
		loadHistory().catch(() => undefined);
	}, [loadHistory]);
	useLayoutEffect(() => {
		const element = scroller.current;
		if (element && atBottom) element.scrollTop = element.scrollHeight;
	});
	const items =
		conversation && history && !history.some(({ id }) => id === conversation.id)
			? [{ id: conversation.id, title: conversation.title }, ...history]
			: history;
	const lastAnswer = conversation?.messages.at(-1);
	const send = (question: string) => {
		setAtBottom(true);
		onSend(question);
	};
	const retry = (answerId: string) => {
		const question = conversation && retryQuestion(conversation, answerId);
		if (question) send(question);
	};
	const open = (id: string) => {
		setHistoryOpen(false);
		setAtBottom(true);
		dispatch({ type: "opening", conversationId: id });
		void run(async () => {
			try {
				dispatch({
					type: "opened",
					conversation: await productApi.request<Conversation>(
						`/conversations/${id}`,
					),
				});
			} catch (error) {
				dispatch({ type: "stopped" });
				throw error;
			}
		});
	};
	const stop = () => {
		if (reply.kind === "waiting" && !prompt.trim()) setPrompt(reply.question);
		dispatch({ type: "stopped" });
	};
	return (
		<div className="flex h-[calc(100dvh-14rem)] min-h-[28rem] flex-col">
			<div className="flex items-center gap-1 border-b border-[var(--neomorph-border)] pb-2">
				<p className="min-w-0 flex-1 truncate text-[15px] font-semibold">
					{conversation?.title}
				</p>
				<IconButton
					label={t("commentaryChat.history")}
					icon={History}
					className="lg:hidden"
					expanded={historyOpen}
					disabled={busy}
					onClick={() => {
						setHistoryOpen(!historyOpen);
						if (!historyOpen) void run(loadHistory);
					}}
				/>
				<IconButton
					label={t("commentaryChat.newConversation")}
					icon={Plus}
					disabled={busy}
					onClick={() => {
						setHistoryOpen(false);
						dispatch({ type: "cleared" });
						input.current?.focus();
					}}
				/>
				{conversation ? (
					<>
						<IconButton
							label={t("commentaryChat.resetMemory")}
							icon={Eraser}
							disabled={busy}
							onClick={() =>
								void run(async () => {
									await productApi.request(
										`/conversations/${conversation.id}/memory`,
										{ method: "DELETE" },
									);
								})
							}
						/>
						<IconButton
							label={t("commentaryChat.deleteConversation")}
							icon={Trash2}
							disabled={busy || inProgress}
							onClick={() =>
								void run(async () => {
									await productApi.request(
										`/conversations/${conversation.id}`,
										{
											method: "DELETE",
										},
									);
									dispatch({ type: "cleared" });
									setPrompt("");
									setHistory(
										(previous) =>
											previous?.filter(({ id }) => id !== conversation.id) ??
											null,
									);
								})
							}
						/>
					</>
				) : null}
			</div>
			<div className="flex min-h-0 flex-1 gap-6">
				<nav
					aria-label={t("commentaryChat.historyLabel")}
					className={`${historyOpen ? "flex" : "hidden"} min-h-0 w-full flex-col gap-2 overflow-y-auto py-4 lg:flex lg:w-[260px] lg:shrink-0 lg:border-e lg:border-[var(--neomorph-border)] lg:pe-4`}
				>
					<h2 className="text-[11px] font-bold uppercase tracking-[1px] text-[var(--text-secondary)]">
						{t("commentaryChat.history")}
					</h2>
					{items?.length ? (
						<ul className="space-y-2">
							{items.map((item) => (
								<li key={item.id}>
									<button
										type="button"
										disabled={busy}
										aria-current={
											item.id === conversation?.id ? "true" : undefined
										}
										onClick={() => open(item.id)}
										className={`w-full truncate rounded-[10px] border p-2.5 text-start text-[13px] disabled:opacity-50 ${item.id === conversation?.id ? "border-[var(--accent)]" : "border-transparent"} bg-[var(--surface-elevated)] ${focusRing}`}
									>
										{item.title || t("commentaryChat.untitled")}
									</button>
								</li>
							))}
						</ul>
					) : items ? (
						<p className="text-sm text-[var(--text-secondary)]">
							{t("commentaryChat.noConversations")}
						</p>
					) : null}
				</nav>
				<div
					className={`${historyOpen ? "hidden" : "flex"} relative min-w-0 flex-1 flex-col lg:flex`}
				>
					<div
						ref={scroller}
						aria-busy={reply.kind === "opening" || reply.kind === "waiting"}
						onScroll={(event) => {
							const element = event.currentTarget;
							setAtBottom(
								element.scrollHeight -
									element.scrollTop -
									element.clientHeight <
									48,
							);
						}}
						className="min-h-0 flex-1 space-y-4 overflow-y-auto py-4"
					>
						{reply.kind === "opening" ? (
							<p className="text-sm text-[var(--text-secondary)]">
								{t("commentaryChat.opening")}
							</p>
						) : (
							<>
								{!conversation && !pending ? (
									<ChatEmptyState
										language={language}
										accessLabel={accessLabel}
										starters={starters}
										onStarter={(question) => {
											setPrompt(question);
											input.current?.focus();
										}}
									/>
								) : null}
								{conversation?.messages.map((message) =>
									message.role === "user" ? (
										<UserBubble
											key={message.id}
											text={message.content}
											you={t("commentaryChat.you")}
										/>
									) : (
										<Answer
											key={message.id}
											message={message}
											reply={reply}
											t={t}
											onRetry={
												message === lastAnswer && !pending
													? () => retry(message.id)
													: undefined
											}
										/>
									),
								)}
								{pending ? (
									<UserBubble text={pending} you={t("commentaryChat.you")} />
								) : null}
								{reply.kind === "waiting" ? (
									<Typing label={t("commentaryChat.writing")} />
								) : null}
								{reply.kind === "failed" ? (
									<Failure
										reply={reply}
										t={t}
										canRetry={!busy}
										onRetry={() => send(reply.question)}
										quota={quota}
									/>
								) : null}
							</>
						)}
					</div>
					{atBottom ? null : (
						<button
							type="button"
							onClick={() => setAtBottom(true)}
							className={`${textButton} absolute inset-x-0 bottom-20 mx-auto w-fit shadow-[4px_4px_12px_var(--neomorph-shadow-dark),-4px_-4px_12px_var(--neomorph-shadow-light)]`}
						>
							<ArrowDown size={16} aria-hidden="true" />
							{t("commentaryChat.jumpToLatest")}
						</button>
					)}
					<p aria-live="polite" className="sr-only">
						{reply.kind === "revealing" ? t("commentaryChat.replied") : ""}
					</p>
					<Composer
						language={language}
						value={prompt}
						onChange={setPrompt}
						placeholder={t(
							conversation
								? "commentaryChat.followUp"
								: "commentaryChat.placeholder",
						)}
						inputRef={input}
						reply={reply}
						disabled={busy || reply.kind === "opening"}
						onSend={() => send(prompt)}
						onStop={stop}
					/>
				</div>
			</div>
		</div>
	);
}
