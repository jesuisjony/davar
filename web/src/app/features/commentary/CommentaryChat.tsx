import {
	canSendFeedback,
	feedbackConfirmationMs,
	feedbackReducer,
	initialFeedback,
	scheduleFeedbackDismissal,
	sendAnswerFeedback,
} from "@davar/shared/answerFeedback";
import {
	type ChatState,
	type ChatStore,
	type ConversationSummary,
	chatStore,
	citedMarkdown,
	conversationSummaries,
	draftMarkdown,
	draftText,
	chipLocale,
	followUpQuestions,
	historyWith,
	idleChat,
	lastQuestion,
	pendingQuestion,
	type Reply,
	replyInProgress,
	rotateThinking,
	type Starter,
	scheduleCopiedReset,
	thinkingInterval,
	thinkingPhrases,
	visibleContent,
} from "@davar/shared/commentaryChat";
import { commentaryCitationLabel } from "@davar/shared/commentaryCitations";
import { openConversation } from "@davar/shared/commentaryRequests";
import type {
	ChatMessage,
	Citation,
	CommentaryContext,
} from "@davar/shared/productContracts";
import {
	ArrowDown,
	ArrowUp,
	BookOpen,
	Check,
	ChevronDown,
	Copy,
	Eraser,
	ExternalLink,
	History,
	Lock,
	MessageSquarePlus,
	MoreHorizontal,
	Pencil,
	Plus,
	RefreshCw,
	Square,
	ThumbsDown,
	ThumbsUp,
	Trash2,
} from "lucide-react";
import {
	type ReactNode,
	type RefObject,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useReducer,
	useRef,
	useState,
} from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { type AppLanguage, translate, useTranslation } from "../../hooks/useTranslation";
import { version } from "../../../../package.json";
import { productApi } from "../../services/productApi";
import {
	focusRing,
	IconButton,
	Menu,
	type MenuItem,
	raised,
	Sheet,
} from "./CommentaryOverlays";

type Translate = ReturnType<typeof useTranslation>["t"];

export type Chat = ChatStore & { state: ChatState };

const column = "mx-auto w-full max-w-[44rem] px-4 sm:px-6";
const pill = `inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-semibold text-[var(--accent-deep)] dark:text-[var(--accent)] hover:bg-[var(--accent-glow)] disabled:opacity-40 ${focusRing}`;
const suggestion = `rounded-2xl bg-[var(--surface-elevated)] px-4 py-2.5 text-start text-[13px] leading-snug text-[var(--text-primary)] hover:bg-[var(--accent-glow)] ${focusRing}`;
const noCitations: Citation[] = [];
const citationChip =
	"mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--accent-glow)] px-1 align-[0.2em] text-[10px] font-semibold leading-none text-[var(--accent-deep)] dark:text-[var(--accent)]";
const prose =
	"break-words text-[15px] leading-7 [&_li]:my-1 [&_ol]:list-decimal [&_ol]:ps-5 [&_p+p]:mt-4 [&_p]:my-0 [&_ul]:list-disc [&_ul]:ps-5 [&_strong]:font-semibold";

export function useChat(): Chat {
	const [state, setState] = useState(idleChat);
	const [store] = useState(() => chatStore(setState));
	return { ...store, state };
}

function Suggestions({
	label,
	items,
	t,
	onPick,
}: {
	label: string;
	items: Starter[];
	t: Translate;
	onPick: (question: string) => void;
}) {
	return (
		<ul aria-label={label} className="flex flex-col items-end gap-2">
			{items.map(({ key, params }) => {
				const question = t(key, params);
				return (
					<li key={key}>
						<button
							type="button"
							onClick={() => onPick(question)}
							className={suggestion}
						>
							{question}
						</button>
					</li>
				);
			})}
		</ul>
	);
}

function EmptyState({
	t,
	starters,
	onStarter,
}: {
	t: Translate;
	starters: Starter[];
	onStarter: (question: string) => void;
}) {
	return (
		<div className="flex min-h-full flex-col justify-end gap-6 pb-2 pt-10">
			<h2 className="font-['Manrope',_'Inter',_sans-serif] text-[28px] leading-tight sm:text-[32px]">
				{t("commentaryChat.title")}
			</h2>
			<Suggestions
				label={t("commentaryChat.startersLabel")}
				items={starters}
				t={t}
				onPick={onStarter}
			/>
		</div>
	);
}

function Composer({
	t,
	value,
	onChange,
	inputRef,
	reply,
	placeholder,
	note,
	editing,
	onCancelEdit,
	onSend,
	onStop,
	disabled,
}: {
	t: Translate;
	value: string;
	onChange: (value: string) => void;
	inputRef: RefObject<HTMLTextAreaElement | null>;
	reply: Reply;
	placeholder: string;
	note?: string;
	editing: boolean;
	onCancelEdit: () => void;
	onSend: () => void;
	onStop: () => void;
	disabled: boolean;
}) {
	const inProgress = replyInProgress(reply);
	const canSend = !disabled && !!value.trim() && !inProgress;
	useLayoutEffect(() => {
		const field = inputRef.current;
		if (!field) return;
		field.style.height = "auto";
		if (value) field.style.height = `${Math.min(field.scrollHeight, 200)}px`;
	}, [value, inputRef]);
	return (
		<div className={`${column} pb-3 pt-2`}>
			{editing ? (
				<p className="flex items-center gap-2 px-2 pb-2 text-[13px] text-[var(--text-secondary)]">
					<Pencil size={14} aria-hidden="true" />
					<span className="flex-1">{t("commentaryChat.editing")}</span>
					<button
						type="button"
						onClick={onCancelEdit}
						className={`rounded-full px-2 py-1 font-semibold text-[var(--accent-deep)] dark:text-[var(--accent)] ${focusRing}`}
					>
						{t("commentaryChat.cancelEdit")}
					</button>
				</p>
			) : null}
			<div
				className={`flex items-end gap-2 rounded-[26px] bg-[var(--ask-field)] p-1.5 ps-5 ${raised}`}
			>
				<textarea
					ref={inputRef}
					aria-label={t("commentaryChat.composerLabel")}
					placeholder={placeholder}
					rows={1}
					value={value}
					onChange={(event) => onChange(event.target.value)}
					onKeyDown={(event) => {
						if (
							event.key !== "Enter" ||
							event.shiftKey ||
							event.nativeEvent.isComposing
						)
							return;
						event.preventDefault();
						if (canSend) onSend();
					}}
					className="max-h-[200px] min-h-10 flex-1 resize-none bg-transparent py-2 text-[15px] leading-6 text-[var(--text-primary)] outline-none placeholder:text-[var(--ask-placeholder)]"
				/>
				<button
					type="button"
					aria-label={t(
						inProgress ? "commentaryChat.stop" : "commentaryChat.send",
					)}
					title={t(inProgress ? "commentaryChat.stop" : "commentaryChat.send")}
					disabled={!inProgress && !canSend}
					onClick={inProgress ? onStop : onSend}
					className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-foreground)] transition-colors disabled:bg-[var(--muted)] disabled:text-[var(--text-secondary)] ${focusRing}`}
				>
					{inProgress ? (
						<Square size={14} fill="currentColor" aria-hidden="true" />
					) : (
						<ArrowUp size={18} aria-hidden="true" />
					)}
				</button>
			</div>
			{note ? (
				<p className="px-2 pt-2 text-center text-[11px] text-[var(--text-secondary)]">
					{note}
				</p>
			) : null}
		</div>
	);
}

function Question({
	text,
	t,
	onEdit,
}: {
	text: string;
	t: Translate;
	onEdit?: () => void;
}) {
	return (
		<div className="group flex flex-col items-end gap-1">
			<p
				dir="auto"
				className="max-w-[85%] whitespace-pre-wrap break-words rounded-[20px] bg-[var(--surface-elevated)] px-4 py-2.5 text-[15px] leading-6"
			>
				<span className="sr-only">{t("commentaryChat.you")}: </span>
				{text}
			</p>
			{onEdit ? (
				<IconButton
					label={t("commentaryChat.edit")}
					icon={Pencil}
					onClick={onEdit}
					className="size-8 opacity-70 group-hover:opacity-100"
				/>
			) : null}
		</div>
	);
}

function Thinking({ t }: { t: Translate }) {
	const [phrase, setPhrase] = useState(0);
	useEffect(() => rotateThinking(setPhrase), []);
	return (
		<p
			role="status"
			className="commentary-thinking w-fit text-sm"
			style={{ animationDuration: `${thinkingInterval}ms` }}
		>
			{t(`commentaryChat.thinking.${thinkingPhrases[phrase]}`)}
		</p>
	);
}

function CopyButton({ text, t }: { text: string; t: Translate }) {
	const [copied, setCopied] = useState(false);
	useEffect(() => scheduleCopiedReset(copied, setCopied), [copied]);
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

function citationName(
	t: Translate,
	citation: Citation | undefined,
	number: string,
) {
	return t("commentaryChat.citation", {
		number,
		label: citation ? commentaryCitationLabel(citation) : "",
	});
}

function Markdown({
	content,
	citations,
	t,
	onCite,
}: {
	content: string;
	citations: Citation[];
	t: Translate;
	onCite: (citation: Citation) => void;
}) {
	const components = useMemo<Components>(
		() => ({
			a: ({ href, title, children }) => {
				const number = String(children);
				const citation = citations[Number(number) - 1];
				if (title === "draft")
					return (
						<span aria-hidden="true" className={citationChip}>
							{number}
						</span>
					);
				if (title !== "citation" || !citation)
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
				return (
					<button
						type="button"
						aria-label={citationName(t, citation, number)}
						title={commentaryCitationLabel(citation)}
						aria-haspopup="dialog"
						onClick={() => onCite(citation)}
						className={`${citationChip} hover:bg-[var(--accent-light)] dark:hover:bg-[var(--accent-glow-dark)] ${focusRing}`}
					>
						{number}
					</button>
				);
			},
		}),
		[citations, t, onCite],
	);
	return (
		<div dir="auto" className={prose}>
			<ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
				{citedMarkdown({ content, citations })}
			</ReactMarkdown>
		</div>
	);
}

function Sources({
	citations,
	t,
	onCite,
}: {
	citations: Citation[];
	t: Translate;
	onCite: (citation: Citation) => void;
}) {
	const [open, setOpen] = useState(false);
	return (
		<div>
			<button
				type="button"
				aria-expanded={open}
				onClick={() => setOpen(!open)}
				className={`-ms-3 ${pill} text-[var(--text-secondary)]`}
			>
				{t("commentaryChat.sourcesCount", { count: citations.length })}
				<ChevronDown
					size={14}
					aria-hidden="true"
					className={open ? "rotate-180" : ""}
				/>
			</button>
			{open ? (
				<ol
					aria-label={t("commentaryChat.sources")}
					className="mt-1 space-y-0.5"
				>
					{citations.map((citation, index) => (
						<li
							key={`${citation.source_url} ${commentaryCitationLabel(citation)}`}
						>
							<button
								type="button"
								dir="auto"
								aria-haspopup="dialog"
								onClick={() => onCite(citation)}
								className={`flex w-full gap-3 rounded-xl px-2 py-1.5 text-start text-[13px] text-[var(--text-secondary)] hover:bg-[var(--muted)] ${focusRing}`}
							>
								<span className="font-semibold text-[var(--accent-deep)] dark:text-[var(--accent)]">
									{index + 1}
								</span>
								<span className="min-w-0 flex-1">
									{commentaryCitationLabel(citation)}
								</span>
							</button>
						</li>
					))}
				</ol>
			) : null}
		</div>
	);
}

function Feedback({
	message,
	language,
}: {
	message: ChatMessage;
	language: AppLanguage;
}) {
	const { t } = useTranslation(language);
	const [state, dispatch] = useReducer(feedbackReducer, initialFeedback);
	const sending = state.status === "sending";
	const field = useRef<HTMLTextAreaElement>(null);
	const open = state.status === "editing" || sending || state.status === "failed";
	useEffect(() => {
		if (state.status === "sent") return scheduleFeedbackDismissal(dispatch);
	}, [state.status]);
	useEffect(() => {
		if (open) field.current?.focus();
	}, [open]);
	if (state.status === "dismissed") return null;
	if (state.status === "sent")
		return (
			<p
				role="status"
				className="commentary-feedback min-w-0 flex-1 self-center px-2 text-sm leading-5 line-clamp-2 text-[var(--text-secondary)]"
				style={{ animationDuration: `${feedbackConfirmationMs}ms` }}
			>
				{t("commentaryChat.feedbackSent")}
			</p>
		);
	return (
		<>
			{(["up", "down"] as const).map((rating) => (
				<IconButton
					key={rating}
					icon={rating === "up" ? ThumbsUp : ThumbsDown}
					label={t(
						rating === "up"
							? "commentaryChat.feedbackUp"
							: "commentaryChat.feedbackDown",
					)}
					pressed={state.rating === rating}
					className="aria-pressed:bg-[var(--accent-glow)] aria-pressed:text-[var(--accent-deep)] dark:aria-pressed:text-[var(--accent)]"
					disabled={sending}
					onClick={() => dispatch({ type: "open", rating })}
				/>
			))}
			{!open ? (
				<IconButton
					icon={MessageSquarePlus}
					label={t("commentaryChat.feedbackNote")}
					onClick={() => dispatch({ type: "open", rating: null })}
				/>
			) : (
				<form
					className="mt-2 basis-full ps-2.5"
					onSubmit={(event) => {
						event.preventDefault();
						void sendAnswerFeedback(productApi, message, state, dispatch, {
							locale: language,
							platform: "web",
							app_version: version,
						});
					}}
				>
					<textarea
						ref={field}
						dir="auto"
						aria-label={t("commentaryChat.feedbackPrompt")}
						placeholder={t("commentaryChat.feedbackPrompt")}
						maxLength={2000}
						rows={2}
						value={state.text}
						disabled={sending}
						onChange={(event) =>
							dispatch({ type: "text", text: event.target.value })
						}
						className={`w-full rounded-2xl bg-[var(--ask-field)] px-4 py-3 text-sm placeholder:text-[var(--ask-placeholder)] ${focusRing} ${raised}`}
					/>
					{state.status === "failed" ? (
						<p role="alert" className="text-sm text-[var(--text-secondary)]">
							{t("commentaryChat.feedbackError")}
						</p>
					) : null}
					<div className="flex justify-end">
						<button
							type="button"
							className={pill}
							disabled={sending}
							onClick={() => dispatch({ type: "cancel" })}
						>
							{t("commentaryChat.feedbackCancel")}
						</button>
						<button
							type="submit"
							className={pill}
							disabled={!canSendFeedback(state)}
						>
							{t("commentaryChat.feedbackSend")}
						</button>
					</div>
				</form>
			)}
		</>
	);
}

function Answer({
	message,
	reply,
	language,
	onCite,
	onRegenerate,
}: {
	message: ChatMessage;
	reply: Reply;
	language: AppLanguage;
	onCite: (citation: Citation) => void;
	onRegenerate?: () => void;
}) {
	const { t } = useTranslation(language);
	const revealing =
		reply.kind === "revealing" && reply.messageId === message.id;
	const citations = message.citations ?? noCitations;
	if (message.state === "pending") return <Thinking t={t} />;
	return (
		<article aria-label={t("commentaryChat.davar")} className="space-y-3">
			{message.state === "failed" ? (
				<p className="text-sm text-[var(--text-secondary)]">
					{t("commentaryChat.answerFailed")}
				</p>
			) : (
				<Markdown
					content={visibleContent(reply, message)}
					citations={citations}
					t={t}
					onCite={onCite}
				/>
			)}
			{revealing ? null : (
				<>
					{citations.length ? (
						<Sources citations={citations} t={t} onCite={onCite} />
					) : null}
					<div className="-ms-2.5 flex flex-wrap">
						{message.state === "complete" ? (
							<CopyButton text={message.content} t={t} />
						) : null}
						{onRegenerate ? (
							<IconButton
								label={t("commentaryChat.regenerate")}
								icon={RefreshCw}
								onClick={onRegenerate}
							/>
						) : null}
						{message.state === "complete" ? (
							<Feedback message={message} language={language} />
						) : null}
					</div>
				</>
			)}
		</article>
	);
}

function Failure({
	reply,
	t,
	canRetry,
	onRetry,
	onReadArticles,
	quota,
}: {
	reply: Extract<Reply, { kind: "failed" }>;
	t: Translate;
	canRetry: boolean;
	onRetry: () => void;
	onReadArticles: () => void;
	quota: ReactNode;
}) {
	if (reply.failure === "quota") return quota;
	return (
		<div role="alert" className="space-y-2">
			<p className="text-sm text-[var(--text-secondary)]">
				{t(
					reply.failure === "rate_limited"
						? "commentaryChat.rateLimited"
						: "featureAvailability.aiUnavailable",
				)}
			</p>
			<div className="-ms-3 flex flex-wrap gap-1">
				<button
					type="button"
					disabled={!canRetry}
					onClick={onRetry}
					className={pill}
				>
					<RefreshCw size={14} aria-hidden="true" />
					{t("common.retry")}
				</button>
				{reply.failure === "unavailable" ? (
					<button type="button" onClick={onReadArticles} className={pill}>
						<BookOpen size={14} aria-hidden="true" />
						{t("commentaryChat.readArticles")}
					</button>
				) : null}
			</div>
		</div>
	);
}

export function QuotaNotice({
	language,
	onReadArticles,
	action,
}: {
	language: AppLanguage;
	onReadArticles: () => void;
	action: { label: string; onSelect: () => void } | null;
}) {
	const { t } = useTranslation(language);
	return (
		<section aria-labelledby="commentary-quota" className="space-y-3 py-2">
			<span className="flex size-10 items-center justify-center rounded-full bg-[var(--accent-glow)] text-[var(--accent-deep)] dark:text-[var(--accent)]">
				<Lock size={18} aria-hidden="true" />
			</span>
			<h3
				id="commentary-quota"
				className="text-[19px] font-semibold leading-snug"
			>
				{t("commentaryChat.quotaTitle")}
			</h3>
			<p className="text-sm text-[var(--text-secondary)]">
				{t("commentaryChat.quotaArticles")}
				{action ? ` ${t("commentaryChat.quotaConnect")}` : ""}
			</p>
			<div className="-ms-3 flex flex-wrap gap-1">
				<button type="button" onClick={onReadArticles} className={pill}>
					<BookOpen size={14} aria-hidden="true" />
					{t("commentaryChat.readArticles")}
				</button>
				{action ? (
					<button
						type="button"
						aria-haspopup="dialog"
						onClick={action.onSelect}
						className={pill}
					>
						{action.label}
					</button>
				) : null}
			</div>
		</section>
	);
}

function SourceSheet({
	citation,
	t,
	onClose,
}: {
	citation: Citation | null;
	t: Translate;
	onClose: () => void;
}) {
	return (
		<Sheet
			open={!!citation}
			title={
				citation?.title || citation?.attribution || t("commentaryChat.sources")
			}
			closeLabel={t("commentaryChat.close")}
			onClose={onClose}
		>
			{citation ? (
				<>
					{citation.excerpt ? (
						<blockquote
							dir="auto"
							className="border-s-2 border-[var(--accent)] ps-4 text-[15px] leading-7"
						>
							<ReactMarkdown allowedElements={["strong"]} unwrapDisallowed>
								{citation.excerpt}
							</ReactMarkdown>
						</blockquote>
					) : null}
					<p dir="auto" className="text-[13px] text-[var(--text-secondary)]">
						{[commentaryCitationLabel(citation), citation.attribution]
							.filter(Boolean)
							.join(" · ")}
					</p>
					<a
						href={citation.source_url}
						target="_blank"
						rel="noreferrer"
						className={`-ms-3 ${pill}`}
					>
						<ExternalLink size={14} aria-hidden="true" />
						{t("commentaryChat.openSource")}
					</a>
				</>
			) : null}
		</Sheet>
	);
}

function HistoryList({
	items,
	current,
	busy,
	t,
	onOpen,
	onNew,
}: {
	items: ConversationSummary[] | null;
	current?: string;
	busy: boolean;
	t: Translate;
	onOpen: (id: string) => void;
	onNew: () => void;
}) {
	return (
		<div className="space-y-3">
			<button
				type="button"
				disabled={busy}
				onClick={onNew}
				className={`-ms-1 ${pill}`}
			>
				<Plus size={15} aria-hidden="true" />
				{t("commentaryChat.newConversation")}
			</button>
			{items?.length ? (
				<ul className="space-y-0.5">
					{items.map((item) => (
						<li key={item.id}>
							<button
								type="button"
								disabled={busy}
								aria-current={item.id === current ? "true" : undefined}
								onClick={() => onOpen(item.id)}
								className={`w-full truncate rounded-xl px-3 py-2 text-start text-[13px] hover:bg-[var(--muted)] disabled:opacity-50 aria-[current]:bg-[var(--accent-glow)] aria-[current]:font-semibold ${focusRing}`}
							>
								{item.title || t("commentaryChat.untitled")}
							</button>
						</li>
					))}
				</ul>
			) : items ? (
				<p className="px-3 text-[13px] text-[var(--text-secondary)]">
					{t("commentaryChat.noConversations")}
				</p>
			) : null}
		</div>
	);
}

export function ChatPanel({
	language,
	chat,
	busy,
	run,
	accountId,
	context,
	clearContext,
	contextLabel,
	prompt,
	setPrompt,
	note,
	starters,
	onSend,
	onStop,
	onReadArticles,
	menu,
	quota,
}: {
	language: AppLanguage;
	chat: Chat;
	busy: boolean;
	run: (action: () => Promise<void>) => Promise<void>;
	accountId?: string;
	context?: CommentaryContext | null;
	clearContext: () => void;
	contextLabel: string | null;
	prompt: string;
	setPrompt: (prompt: string) => void;
	note?: string;
	starters: Starter[];
	onSend: (question: string, replace: boolean) => void;
	onStop: () => void;
	onReadArticles: () => void;
	menu: MenuItem[];
	quota: ReactNode;
}) {
	const { t } = useTranslation(language);
	const { state, dispatch } = chat;
	const { conversation, reply } = state;
	const [history, setHistory] = useState<ConversationSummary[] | null>(null);
	const [drawer, setDrawer] = useState(false);
	const [atBottom, setAtBottom] = useState(true);
	const [editing, setEditing] = useState(false);
	const [citation, setCitation] = useState<Citation | null>(null);
	const scroller = useRef<HTMLDivElement>(null);
	const input = useRef<HTMLTextAreaElement>(null);
	const pending = pendingQuestion(reply);
	const draft = draftText(reply);
	const settled = reply.kind === "idle";
	const loadHistory = useCallback(async () => {
		setHistory(
			conversationSummaries(
				await productApi.request<unknown>("/conversations"),
			),
		);
	}, []);
	useEffect(() => {
		if (accountId) loadHistory().catch(() => undefined);
	}, [accountId, loadHistory]);
	useLayoutEffect(() => {
		const element = scroller.current;
		if (element && atBottom) element.scrollTop = element.scrollHeight;
	});
	const items = historyWith(history, conversation);
	const lastAnswer = conversation?.messages.at(-1);
	const previous = lastQuestion(conversation);
	const send = (question: string, replace = false) => {
		setAtBottom(true);
		setEditing(false);
		onSend(question, replace);
	};
	const fill = (question: string) => {
		setPrompt(question);
		input.current?.focus();
	};
	const open = (id: string) => {
		clearContext();
		setPrompt("");
		setDrawer(false);
		setAtBottom(true);
		setEditing(false);
		dispatch({ type: "opening", conversationId: id });
		void run(() => openConversation(productApi, dispatch, id));
	};
	const startNew = (keep = true) => {
		clearContext();
		setPrompt("");
		if (keep && conversation)
			setHistory((saved) => historyWith(saved ?? [], conversation));
		setDrawer(false);
		setEditing(false);
		dispatch({ type: "cleared" });
		input.current?.focus();
	};
	const conversationItems: MenuItem[] = conversation
		? [
				{
					label: t("commentaryChat.resetMemory"),
					icon: Eraser,
					disabled: busy,
					onSelect: () =>
						void run(async () => {
							await productApi.request(
								`/conversations/${conversation.id}/memory`,
								{
									method: "DELETE",
								},
							);
						}),
				},
				{
					label: t("commentaryChat.deleteConversation"),
					icon: Trash2,
					disabled: busy || replyInProgress(reply),
					onSelect: () =>
						void run(async () => {
							await productApi.request(`/conversations/${conversation.id}`, {
								method: "DELETE",
							});
							startNew(false);
							setPrompt("");
							setHistory(
								(saved) =>
									saved?.filter(({ id }) => id !== conversation.id) ?? null,
							);
						}),
				},
			]
		: [];
	const list = (
		<HistoryList
			items={items}
			current={conversation?.id}
			busy={busy}
			t={t}
			onOpen={open}
			onNew={() => startNew()}
		/>
	);
	return (
		<div className="-mb-10 flex h-[calc(100dvh-9rem)] min-h-[30rem] gap-6 md:-mb-32">
			<nav
				aria-label={t("commentaryChat.historyLabel")}
				className="hidden w-60 shrink-0 overflow-y-auto pt-1 lg:block"
			>
				{list}
			</nav>
			<section
				aria-label={t("tabs.commentary")}
				className="relative flex min-w-0 flex-1 flex-col"
			>
				<header className="flex items-center gap-1">
					<IconButton
						label={t("commentaryChat.history")}
						icon={History}
						popup="dialog"
						className="lg:hidden"
						disabled={busy}
						onClick={() => {
							setDrawer(true);
							if (accountId) void run(loadHistory);
						}}
					/>
					{contextLabel ? (
						<p
							dir="auto"
							title={contextLabel}
							className="min-w-0 truncate rounded-full bg-[var(--accent-glow)] px-3 py-1 text-[12px] font-semibold text-[var(--accent-deep)] dark:text-[var(--accent)]"
						>
							{contextLabel}
						</p>
					) : null}
					<p className="min-w-0 flex-1 truncate px-2 text-[13px] text-[var(--text-secondary)]">
						{conversation?.title}
					</p>
					<IconButton
						label={t("commentaryChat.newConversation")}
						icon={Plus}
						disabled={busy}
						onClick={() => startNew()}
						className="lg:hidden"
					/>
					<Menu
						label={t("commentaryChat.more")}
						icon={MoreHorizontal}
						items={[...menu, ...conversationItems]}
					/>
				</header>
				<div
					ref={scroller}
					aria-busy={reply.kind === "opening" || reply.kind === "waiting"}
					onScroll={(event) => {
						const element = event.currentTarget;
						setAtBottom(
							element.scrollHeight - element.scrollTop - element.clientHeight <
								48,
						);
					}}
					className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]"
				>
					<div className={`${column} flex min-h-full flex-col gap-8 py-6`}>
						{reply.kind === "opening" ? (
							<p className="text-sm text-[var(--text-secondary)]">
								{t("commentaryChat.opening")}
							</p>
						) : (
							<>
								{!conversation?.messages.length && !pending ? (
									<EmptyState t={t} starters={starters} onStarter={fill} />
								) : null}
								{conversation?.messages.map((message, index) =>
									message.role === "user" ? (
										<Question
											key={message.id}
											text={message.content}
											t={t}
											onEdit={
												settled &&
												previous !== null &&
												index === conversation.messages.length - 2
													? () => {
															setEditing(true);
															fill(message.content);
														}
													: undefined
											}
										/>
									) : (
										<Answer
											key={message.id}
											message={message}
											reply={reply}
											language={language}
											onCite={setCitation}
											onRegenerate={
												message === lastAnswer && settled && previous !== null
													? () => send(previous, true)
													: undefined
											}
										/>
									),
								)}
								{settled &&
								lastAnswer?.role === "assistant" &&
								lastAnswer.state === "complete" ? (
									<Suggestions
										label={t("commentaryChat.followUpsLabel")}
										items={followUpQuestions(
											lastAnswer,
											context,
											chipLocale(lastAnswer.generation, language),
										)}
										t={(key, params) =>
											translate(chipLocale(lastAnswer.generation, language), key, params)
										}
										onPick={(question) => send(question)}
									/>
								) : null}
								{pending ? <Question text={pending} t={t} /> : null}
								{reply.kind === "waiting" ? <Thinking t={t} /> : null}
								{draft !== null ? (
									<article
										aria-label={t("commentaryChat.davar")}
										aria-busy="true"
									>
										<Markdown
											content={draftMarkdown(draft)}
											citations={noCitations}
											t={t}
											onCite={setCitation}
										/>
									</article>
								) : null}
								{reply.kind === "failed" ? (
									<Failure
										reply={reply}
										t={t}
										canRetry={!busy}
										onRetry={() => send(reply.question, !!reply.replace)}
										onReadArticles={onReadArticles}
										quota={quota}
									/>
								) : null}
							</>
						)}
					</div>
				</div>
				{atBottom ? null : (
					<button
						type="button"
						aria-label={t("commentaryChat.jumpToLatest")}
						title={t("commentaryChat.jumpToLatest")}
						onClick={() => setAtBottom(true)}
						className={`absolute inset-x-0 bottom-32 mx-auto inline-flex size-10 items-center justify-center rounded-full bg-[var(--background)] text-[var(--text-secondary)] ${raised} ${focusRing}`}
					>
						<ArrowDown size={18} aria-hidden="true" />
					</button>
				)}
				<p aria-live="polite" className="sr-only">
					{reply.kind === "revealing" ? t("commentaryChat.replied") : ""}
				</p>
				<Composer
					t={t}
					value={prompt}
					onChange={setPrompt}
					inputRef={input}
					reply={reply}
					placeholder={t(
						conversation
							? "commentaryChat.followUp"
							: "commentaryChat.placeholder",
					)}
					note={note}
					editing={editing}
					onCancelEdit={() => {
						setEditing(false);
						setPrompt("");
					}}
					disabled={busy || reply.kind === "opening"}
					onSend={() => send(prompt, editing)}
					onStop={onStop}
				/>
			</section>
			<Sheet
				open={drawer}
				title={t("commentaryChat.history")}
				closeLabel={t("commentaryChat.close")}
				onClose={() => setDrawer(false)}
			>
				{list}
			</Sheet>
			<SourceSheet
				citation={citation}
				t={t}
				onClose={() => setCitation(null)}
			/>
		</div>
	);
}
