import { BOOKS } from "./books";
import { citationMarksLeftToRight } from "./commentaryCitations";
import { ProductApiError, type ProductClient } from "./productClient";
import type {
	Article,
	ChatMessage,
	CommentaryContext,
	Conversation,
} from "./productContracts";

export type ChatFailure = "quota" | "rate_limited" | "unavailable";

export type Reply =
	| { kind: "idle" }
	| { kind: "opening"; conversationId: string }
	| { kind: "waiting"; requestId: string; question: string }
	| { kind: "revealing"; messageId: string; shown: number }
	| { kind: "failed"; question: string; failure: ChatFailure };

export type ChatState = { conversation: Conversation | null; reply: Reply };

export type ChatEvent =
	| { type: "opening"; conversationId: string }
	| { type: "opened"; conversation: Conversation }
	| { type: "cleared" }
	| { type: "sent"; requestId: string; question: string }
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

function revealFrom(conversation: Conversation): Reply {
	const last = conversation.messages.at(-1);
	if (last?.role !== "assistant" || last.state !== "complete" || !last.content)
		return idle;
	return {
		kind: "revealing",
		messageId: last.id,
		shown: nextShown(last.content, 0),
	};
}

export function awaiting(state: ChatState, requestId: string): boolean {
	return state.reply.kind === "waiting" && state.reply.requestId === requestId;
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
				...state,
				reply: {
					kind: "waiting",
					requestId: event.requestId,
					question: event.question,
				},
			};
		case "answered":
			return awaiting(state, event.requestId)
				? {
						conversation: event.conversation,
						reply: revealFrom(event.conversation),
					}
				: state;
		case "revealed": {
			const reply = state.reply;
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
			return state.reply.kind === "waiting" ||
				state.reply.kind === "revealing" ||
				state.reply.kind === "opening"
				? { ...state, reply: idle }
				: state;
		case "failed":
			return state.reply.kind === "waiting" &&
				state.reply.requestId === event.requestId
				? {
						...state,
						reply: {
							kind: "failed",
							question: state.reply.question,
							failure: event.failure,
						},
					}
				: state;
	}
}

export function pendingQuestion(reply: Reply): string | null {
	return reply.kind === "waiting" || reply.kind === "failed"
		? reply.question
		: null;
}

export function replyInProgress(reply: Reply): boolean {
	return reply.kind === "waiting" || reply.kind === "revealing";
}

export function visibleContent(reply: Reply, message: ChatMessage): string {
	return reply.kind === "revealing" && reply.messageId === message.id
		? message.content.slice(0, reply.shown)
		: message.content;
}

export function retryQuestion(
	conversation: Conversation,
	answerId: string,
): string | null {
	const index = conversation.messages.findIndex(
		(message) => message.id === answerId,
	);
	return (
		conversation.messages
			.slice(0, Math.max(index, 0))
			.reverse()
			.find((message) => message.role === "user")?.content ?? null
	);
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
	language: "en" | "es" | "he",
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

export function starterQuestions(
	context: CommentaryContext | null | undefined,
	language: "en" | "es" | "he",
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

export type ChatStore = {
	get: () => ChatState;
	dispatch: (event: ChatEvent) => void;
	subscribe: (listener: () => void) => () => void;
};

export function createChatStore(revealDelay = 30): ChatStore {
	let state = idleChat;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const listeners = new Set<() => void>();
	const dispatch = (event: ChatEvent) => {
		const next = chatReducer(state, event);
		if (next === state) return;
		const replyChanged = next.reply !== state.reply;
		state = next;
		if (replyChanged) {
			clearTimeout(timer);
			if (state.reply.kind === "revealing")
				timer = setTimeout(() => dispatch({ type: "revealed" }), revealDelay);
		}
		for (const listener of listeners) listener();
	};
	return {
		get: () => state,
		dispatch,
		subscribe: (listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
	};
}

export async function askQuestion(
	client: ProductClient,
	question: {
		conversationId: string | null | undefined;
		content: string;
		context: CommentaryContext | null | undefined;
		requestId: string;
		locale: "en" | "es" | "he";
	},
): Promise<Conversation> {
	const id =
		question.conversationId ||
		(
			await client.request<{ id: string }>("/conversations", {
				method: "POST",
				body: { title: question.content.slice(0, 80) },
			})
		).id;
	await client.request(`/conversations/${id}/messages`, {
		method: "POST",
		body: {
			content: question.content,
			context: question.context,
			request_id: question.requestId,
			locale: question.locale,
		},
	});
	return client.request<Conversation>(`/conversations/${id}`);
}

export function articlesPage(
	client: ProductClient,
	offset: number,
): Promise<{ articles: Article[]; next_offset?: number | null }> {
	return client.request(`/articles${offset ? `?offset=${offset}` : ""}`, {
		public: true,
		cache: true,
	});
}

export async function openConversation(
	client: ProductClient,
	dispatch: (event: ChatEvent) => void,
	id: string,
	cache = false,
): Promise<void> {
	dispatch({ type: "opening", conversationId: id });
	try {
		dispatch({
			type: "opened",
			conversation: await client.request<Conversation>(`/conversations/${id}`, {
				cache,
			}),
		});
	} catch (error) {
		dispatch({ type: "stopped" });
		throw error;
	}
}
