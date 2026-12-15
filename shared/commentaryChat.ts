import { BOOKS } from "./books";
import { citationMarksLeftToRight } from "./commentaryCitations";
import { ProductApiError } from "./productClient";
import type {
	ChatMessage,
	CommentaryContext,
	Conversation,
} from "./productContracts";

export type ChatFailure = "quota" | "rate_limited" | "unavailable";

type Asked = { requestId: string; question: string; replace?: true };

export type Reply =
	| { kind: "idle" }
	| { kind: "opening"; conversationId: string }
	| ({ kind: "waiting" } & Asked)
	| ({ kind: "streaming"; text: string; shown: number; skip?: true } & Asked)
	| { kind: "revealing"; messageId: string; shown: number }
	| { kind: "failed"; question: string; failure: ChatFailure; replace?: true };

export type ChatState = { conversation: Conversation | null; reply: Reply };

export type ChatEvent =
	| { type: "opening"; conversationId: string }
	| { type: "opened"; conversation: Conversation }
	| { type: "cleared" }
	| { type: "sent"; requestId: string; question: string; replace?: boolean }
	| { type: "delta"; requestId: string; text: string }
	| { type: "answered"; requestId: string; conversation: Conversation }
	| { type: "revealed" }
	| { type: "stopped" }
	| { type: "failed"; requestId: string; failure: ChatFailure };

export type ConversationSummary = { id: string; title: string };

export type Starter = { key: string; params?: Record<string, string> };

export const idleChat: ChatState = {
	conversation: null,
	reply: { kind: "idle" },
};

const idle: Reply = { kind: "idle" };

const revealSteps = 60;

function nextShown(content: string, shown: number): number {
	const target = shown + Math.max(1, Math.ceil(content.length / revealSteps));
	const wordEnd = content.slice(target).search(/\s/);
	return wordEnd === -1 ? content.length : target + wordEnd;
}

function revealFrom(conversation: Conversation, reply: Reply): Reply {
	const last = conversation.messages.at(-1);
	if (last?.role !== "assistant" || last.state !== "complete" || !last.content)
		return idle;
	if (reply.kind === "streaming" && reply.skip) return idle;
	const shown = Math.max(
		nextShown(last.content, 0),
		reply.kind === "streaming" ? reply.shown : 0,
	);
	return shown >= last.content.length
		? idle
		: { kind: "revealing", messageId: last.id, shown };
}

function withoutLastExchange(conversation: Conversation | null) {
	if (!conversation) return conversation;
	const [question, answer] = conversation.messages.slice(-2);
	return question?.role === "user" && answer?.role === "assistant"
		? { ...conversation, messages: conversation.messages.slice(0, -2) }
		: conversation;
}

function asked(reply: Reply, requestId: string) {
	return (reply.kind === "waiting" || reply.kind === "streaming") &&
		reply.requestId === requestId
		? reply
		: null;
}

export function awaiting(state: ChatState, requestId: string): boolean {
	return !!asked(state.reply, requestId);
}

function revealPending(reply: Reply): boolean {
	return (
		reply.kind === "revealing" ||
		(reply.kind === "streaming" && !reply.skip && reply.shown < reply.text.length)
	);
}

export function chatReducer(state: ChatState, event: ChatEvent): ChatState {
	switch (event.type) {
		case "opening":
			return {
				...state,
				reply: { kind: "opening", conversationId: event.conversationId },
			};
		case "opened":
			return state.reply.kind === "opening" &&
				state.reply.conversationId === event.conversation.id
				? { conversation: event.conversation, reply: idle }
				: state;
		case "cleared":
			return idleChat;
		case "sent":
			return {
				conversation: event.replace
					? withoutLastExchange(state.conversation)
					: state.conversation,
				reply: {
					kind: "waiting",
					requestId: event.requestId,
					question: event.question,
					...(event.replace ? { replace: true as const } : {}),
				},
			};
		case "delta": {
			const reply = asked(state.reply, event.requestId);
			if (!reply) return state;
			const text = (reply.kind === "streaming" ? reply.text : "") + event.text;
			const shown =
				reply.kind !== "streaming"
					? nextShown(text, 0)
					: reply.skip
						? text.length
						: reply.shown;
			return {
				...state,
				reply: { ...reply, kind: "streaming", text, shown },
			};
		}
		case "answered":
			return awaiting(state, event.requestId)
				? {
						conversation: event.conversation,
						reply: revealFrom(event.conversation, state.reply),
					}
				: state;
		case "revealed": {
			const reply = state.reply;
			if (reply.kind === "streaming")
				return reply.skip
					? state
					: {
							...state,
							reply: {
								...reply,
								shown: Math.min(nextShown(reply.text, reply.shown), reply.text.length),
							},
						};
			if (reply.kind !== "revealing") return state;
			const content =
				state.conversation?.messages.find(
					(message) => message.id === reply.messageId,
				)?.content ?? "";
			const shown = nextShown(content, reply.shown);
			return {
				...state,
				reply: shown >= content.length ? idle : { ...reply, shown },
			};
		}
		case "stopped":
			if (state.reply.kind === "streaming")
				return {
					...state,
					reply: {
						...state.reply,
						shown: state.reply.text.length,
						skip: true,
					},
				};
			return state.reply.kind === "waiting" ||
				state.reply.kind === "revealing" ||
				state.reply.kind === "opening"
				? { ...state, reply: idle }
				: state;
		case "failed": {
			const reply = asked(state.reply, event.requestId);
			return reply
				? {
						...state,
						reply: {
							kind: "failed",
							question: reply.question,
							failure: event.failure,
							...(reply.replace ? { replace: true as const } : {}),
						},
					}
				: state;
		}
	}
}

export type ChatStore = {
	dispatch: (event: ChatEvent) => void;
	latest: () => ChatState;
};

export function chatStore(publish: (state: ChatState) => void): ChatStore {
	let latest = idleChat;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const dispatch = (event: ChatEvent) => {
		latest = chatReducer(latest, event);
		publish(latest);
		if (!revealPending(latest.reply)) {
			clearTimeout(timer);
			timer = undefined;
			return;
		}
		timer ??= setTimeout(() => {
			timer = undefined;
			dispatch({ type: "revealed" });
		}, 30);
	};
	return { dispatch, latest: () => latest };
}

export function scheduleCopiedReset(
	copied: boolean,
	setCopied: (copied: boolean) => void,
): (() => void) | undefined {
	if (!copied) return;
	const timer = setTimeout(() => setCopied(false), 2000);
	return () => clearTimeout(timer);
}

export const thinkingPhrases = [
	"shaul",
	"dots",
	"texts",
	"midrash",
	"roots",
	"context",
] as const;

export const thinkingInterval = 2400;

export function rotateThinking(
	setPhrase: (next: (index: number) => number) => void,
): () => void {
	const timer = setInterval(
		() => setPhrase((index) => (index + 1) % thinkingPhrases.length),
		thinkingInterval,
	);
	return () => clearInterval(timer);
}

export function pendingQuestion(reply: Reply): string | null {
	return reply.kind === "waiting" ||
		reply.kind === "streaming" ||
		reply.kind === "failed"
		? reply.question
		: null;
}

export function replyInProgress(reply: Reply): boolean {
	return (
		reply.kind === "waiting" ||
		reply.kind === "revealing" ||
		(reply.kind === "streaming" && !reply.skip)
	);
}

export function draftText(reply: Reply): string | null {
	return reply.kind === "streaming" ? reply.text.slice(0, reply.shown) : null;
}

export function lastQuestion(conversation: Conversation | null): string | null {
	const [question, answer] = conversation?.messages.slice(-2) ?? [];
	return question?.role === "user" && answer?.role === "assistant"
		? question.content
		: null;
}

export function visibleContent(reply: Reply, message: ChatMessage): string {
	return reply.kind === "revealing" && reply.messageId === message.id
		? message.content.slice(0, reply.shown)
		: message.content;
}

const failures: Record<string, ChatFailure> = {
	provider_connection_required: "quota",
	rate_limited: "rate_limited",
	conversation_busy: "rate_limited",
};

export function chatFailure(error: unknown): ChatFailure {
	return error instanceof ProductApiError
		? (failures[error.code] ?? "unavailable")
		: "unavailable";
}

export function citedMarkdown(
	message: Pick<ChatMessage, "content" | "citations">,
): string {
	return citationMarksLeftToRight(message.content).replace(
		/\u200e\[(\d+)\](?!\()/g,
		(mark, number: string) => {
			const citation = message.citations?.[Number(number) - 1];
			if (!citation) return mark;
			const url = citation.source_url.replace(/[<>\s]/g, encodeURIComponent);
			return `\u200e[${number}](<${url}> "citation")`;
		},
	);
}

export function historyWith<T extends ConversationSummary[] | null>(
	history: T,
	conversation: Conversation | null,
): T {
	return conversation &&
		history &&
		!history.some(({ id }) => id === conversation.id)
		? ([{ id: conversation.id, title: conversation.title }, ...history] as T)
		: history;
}

export function draftMarkdown(text: string): string {
	return citationMarksLeftToRight(text).replace(
		/\u200e\[(\d+)\](?!\()/g,
		'\u200e[$1](#source "draft")',
	);
}

export function conversationSummaries(payload: unknown): ConversationSummary[] {
	const items = (payload as { conversations?: unknown } | null)?.conversations;
	return Array.isArray(items)
		? items.filter(
				(item): item is ConversationSummary =>
					typeof item?.id === "string" && typeof item.title === "string",
			)
		: [];
}

function passageReference(
	context: CommentaryContext,
	language: "en" | "es" | "he" | "fr",
): string {
	const { book_id, chapter, verse } = context.reference;
	const book = BOOKS.find((record) => record.id === book_id);
	const name = !book
		? book_id
		: language === "es"
			? book.spanish_name
			: language === "he"
				? book.hebrew_name
				: book.name;
	return `${name} ${chapter}:${verse}`;
}

const generalStarters: Starter[] = ["sonOfMan", "sonOfGod", "father", "faith"].map(
	(id) => ({ key: `commentaryChat.starters.${id}` }),
);

const CHIP_LOCALES = ["en", "es", "he", "fr"] as const;
export type ChipLocale = (typeof CHIP_LOCALES)[number];

export function chipLocale(
	generation: { locale?: string | null } | null | undefined,
	ui: ChipLocale,
): ChipLocale {
	const locale = generation?.locale;
	return locale === "en" || locale === "es" || locale === "he" || locale === "fr" ? locale : ui;
}

export function followUpQuestions(
	message: Pick<ChatMessage, "citations">,
	context: CommentaryContext | null | undefined,
	language: "en" | "es" | "he" | "fr",
): Starter[] {
	const title = message.citations?.find((citation) => citation.title)?.title;
	return [
		...(title
			? [{ key: "commentaryChat.followUps.source", params: { title } }]
			: []),
		{ key: "commentaryChat.followUps.simpler" },
		context
			? {
					key: "commentaryChat.followUps.passage",
					params: { reference: passageReference(context, language) },
				}
			: { key: "commentaryChat.followUps.scripture" },
	];
}

export function contextLabel(
	context: CommentaryContext | null | undefined,
	language: "en" | "es" | "he" | "fr",
): string | null {
	if (!context) return null;
	const word = context.kind === "word" ? context.selected_text?.trim() : "";
	const reference = passageReference(context, language);
	return word ? `${reference} · ${word}` : reference;
}

export function starterQuestions(
	context: CommentaryContext | null | undefined,
	language: "en" | "es" | "he" | "fr",
): Starter[] {
	if (!context) return generalStarters;
	const reference = passageReference(context, language);
	const word = context.kind === "word" ? context.selected_text?.trim() : "";
	return [
		...(word
			? [{ key: "commentaryChat.starters.word", params: { word, reference } }]
			: []),
		{ key: "commentaryChat.starters.passage", params: { reference } },
		{ key: "commentaryChat.starters.passageShaul", params: { reference } },
		{ key: "commentaryChat.starters.passageContext", params: { reference } },
	];
}
