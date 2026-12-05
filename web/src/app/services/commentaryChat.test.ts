import { expect, test } from "bun:test";
import {
	type ChatEvent,
	type ChatState,
	chatFailure,
	chatReducer,
	citedMarkdown,
	conversationSummaries,
	createChatStore,
	idleChat,
	pendingQuestion,
	retryQuestion,
	starterQuestions,
	visibleContent,
} from "@davar/shared/commentaryChat";
import { ProductApiError } from "@davar/shared/productClient";
import type {
	ChatMessage,
	CommentaryContext,
	Conversation,
} from "@davar/shared/productContracts";
import en from "../../../../locales/en.json";
import es from "../../../../locales/es.json";
import he from "../../../../locales/he.json";

const message = (
	id: string,
	role: ChatMessage["role"],
	content: string,
	state: ChatMessage["state"] = "complete",
): ChatMessage => ({
	id,
	role,
	content,
	citations: null,
	state,
	generation: {},
});

const answerText = "Abba is the intimate Aramaic word for father.";
const thread: Conversation = {
	id: "thread",
	title: "Abba",
	messages: [
		message("question", "user", "What is Abba?"),
		message("answer", "assistant", answerText),
	],
};

const play = (events: ChatEvent[], from: ChatState = idleChat) =>
	events.reduce(chatReducer, from);

const answerOf = (state: ChatState) =>
	visibleContent(
		state.reply,
		state.conversation?.messages.find(({ id }) => id === "answer") ??
			message("missing", "assistant", ""),
	);

test("a sent question waits with an optimistic bubble, then reveals the answer word by word until idle", () => {
	const waiting = play([
		{ type: "sent", requestId: "r1", question: "What is Abba?" },
	]);
	expect(waiting.reply.kind).toBe("waiting");
	expect(pendingQuestion(waiting.reply)).toBe("What is Abba?");
	expect(waiting.conversation).toBeNull();

	let state = chatReducer(waiting, {
		type: "answered",
		requestId: "r1",
		conversation: thread,
	});
	expect(state.conversation).toBe(thread);
	expect(pendingQuestion(state.reply)).toBeNull();
	expect(state.reply.kind).toBe("revealing");
	const revealed = [answerOf(state)];
	while (state.reply.kind === "revealing") {
		state = chatReducer(state, { type: "revealed" });
		revealed.push(answerOf(state));
	}
	expect(revealed[0]).toBe("Abba");
	expect(revealed.length).toBeGreaterThan(3);
	for (const [index, text] of revealed.entries()) {
		expect(answerText.startsWith(text)).toBe(true);
		if (index > 0)
			expect(text.length).toBeGreaterThan(revealed[index - 1].length);
		if (text !== answerText) expect(answerText[text.length]).toMatch(/\s/);
	}
	expect(revealed.at(-1)).toBe(answerText);
	expect(state.reply).toEqual({ kind: "idle" });
});

test("a long answer is revealed in a bounded number of steps", () => {
	const long = Array.from({ length: 900 }, (_, index) => `word${index}`).join(
		" ",
	);
	let state = play([
		{ type: "sent", requestId: "r1", question: "Long?" },
		{
			type: "answered",
			requestId: "r1",
			conversation: {
				...thread,
				messages: [message("answer", "assistant", long)],
			},
		},
	]);
	let steps = 0;
	while (state.reply.kind === "revealing") {
		state = chatReducer(state, { type: "revealed" });
		steps++;
	}
	expect(steps).toBeLessThanOrEqual(61);
	expect(answerOf(state)).toBe(long);
});

test("answers without a finished assistant reply show the thread at once", () => {
	for (const messages of [
		[message("question", "user", "What is Abba?")],
		[
			message("question", "user", "What is Abba?"),
			message("answer", "assistant", "Response unavailable.", "failed"),
		],
	]) {
		const state = play([
			{ type: "sent", requestId: "r1", question: "What is Abba?" },
			{
				type: "answered",
				requestId: "r1",
				conversation: { ...thread, messages },
			},
		]);
		expect(state.reply).toEqual({ kind: "idle" });
		expect(state.conversation?.messages).toEqual(messages);
	}
});

test("replies and failures for a request that is no longer current are ignored", () => {
	const stopped = play([
		{ type: "sent", requestId: "r1", question: "First?" },
		{ type: "stopped" },
		{ type: "answered", requestId: "r1", conversation: thread },
		{ type: "failed", requestId: "r1", failure: "quota" },
	]);
	expect(stopped).toEqual(idleChat);

	const replaced = play([
		{ type: "sent", requestId: "r1", question: "First?" },
		{ type: "sent", requestId: "r2", question: "Second?" },
		{ type: "answered", requestId: "r1", conversation: thread },
		{ type: "failed", requestId: "r1", failure: "rate_limited" },
	]);
	expect(replaced.conversation).toBeNull();
	expect(replaced.reply).toEqual({
		kind: "waiting",
		requestId: "r2",
		question: "Second?",
	});

	const newChat = play([
		{ type: "opening", conversationId: "thread" },
		{ type: "opened", conversation: thread },
		{ type: "sent", requestId: "r1", question: "Follow-up?" },
		{ type: "cleared" },
		{ type: "answered", requestId: "r1", conversation: thread },
	]);
	expect(newChat).toEqual(idleChat);
});

test("stop abandons a wait, finishes a reveal at once, and leaves settled states alone", () => {
	const waiting = play([
		{ type: "sent", requestId: "r1", question: "What is Abba?" },
	]);
	const afterWait = chatReducer(waiting, { type: "stopped" });
	expect(afterWait.reply).toEqual({ kind: "idle" });
	expect(pendingQuestion(afterWait.reply)).toBeNull();

	const revealing = chatReducer(waiting, {
		type: "answered",
		requestId: "r1",
		conversation: thread,
	});
	const afterReveal = chatReducer(revealing, { type: "stopped" });
	expect(afterReveal.reply).toEqual({ kind: "idle" });
	expect(answerOf(afterReveal)).toBe(answerText);

	const opening = play([{ type: "opening", conversationId: "thread" }]);
	expect(chatReducer(opening, { type: "stopped" })).toEqual(idleChat);

	expect(chatReducer(idleChat, { type: "stopped" })).toBe(idleChat);
	const failed = chatReducer(waiting, {
		type: "failed",
		requestId: "r1",
		failure: "quota",
	});
	expect(chatReducer(failed, { type: "stopped" })).toBe(failed);
});

test("a failed request keeps the question next to the reason", () => {
	for (const failure of ["quota", "rate_limited", "unavailable"] as const) {
		const state = play([
			{ type: "sent", requestId: "r1", question: "What is Abba?" },
			{ type: "failed", requestId: "r1", failure },
		]);
		expect(state.reply).toEqual({
			kind: "failed",
			question: "What is Abba?",
			failure,
		});
		expect(pendingQuestion(state.reply)).toBe("What is Abba?");
	}
});

test("only the conversation opened last replaces the thread", () => {
	const other = { ...thread, id: "other" };
	const loading = play([
		{ type: "opening", conversationId: "thread" },
		{ type: "opening", conversationId: "other" },
		{ type: "opened", conversation: thread },
	]);
	expect(loading.conversation).toBeNull();
	expect(loading.reply).toEqual({ kind: "opening", conversationId: "other" });
	const opened = chatReducer(loading, { type: "opened", conversation: other });
	expect(opened).toEqual({ conversation: other, reply: { kind: "idle" } });
	expect(chatReducer(opened, { type: "cleared" })).toEqual(idleChat);
});

test("errors are classified by the codes the API sends", () => {
	expect(
		chatFailure(new ProductApiError("provider_connection_required", 402)),
	).toBe("quota");
	expect(chatFailure(new ProductApiError("rate_limited", 429))).toBe(
		"rate_limited",
	);
	expect(chatFailure(new ProductApiError("conversation_busy", 409))).toBe(
		"rate_limited",
	);
	expect(
		chatFailure(new ProductApiError("provider_response_unavailable", 503)),
	).toBe("unavailable");
	expect(chatFailure(new ProductApiError("ai_unavailable", 503))).toBe(
		"unavailable",
	);
	expect(chatFailure(new Error("network down"))).toBe("unavailable");
	expect(chatFailure("timeout")).toBe("unavailable");
});

const citation = (source_url: string) => ({
	source_id: source_url,
	source_url,
	revision: "fixture",
	attribution: "Davar test fixture",
});

test("citation markers with a source become links and the rest stay plain text", () => {
	expect(
		citedMarkdown({
			content:
				"Abba means father [1]. See also [3] and [the Targum](https://example.test/targum).",
			citations: [citation("https://example.test/a")],
		}),
	).toBe(
		'Abba means father \u200e[1](<https://example.test/a> "citation"). See also \u200e[3] and [the Targum](https://example.test/targum).',
	);
	expect(citedMarkdown({ content: "No sources [1]", citations: null })).toBe(
		"No sources \u200e[1]",
	);
	expect(
		citedMarkdown({
			content: "Two [1][2]",
			citations: [
				citation("https://example.test/a b"),
				citation("https://example.test/<b>"),
			],
		}),
	).toBe(
		'Two \u200e[1](<https://example.test/a%20b> "citation")\u200e[2](<https://example.test/%3Cb%3E> "citation")',
	);
});

test("Hebrew answers keep a left-to-right mark before each citation link", () => {
	const marked = citedMarkdown({
		content: "כבוד יהוה [1]. עוד \u200e[1]",
		citations: [citation("https://example.test/he")],
	});
	expect(marked).toBe(
		'כבוד יהוה \u200e[1](<https://example.test/he> "citation"). עוד \u200e[1](<https://example.test/he> "citation")',
	);
	expect(marked.match(/\u200e/g)).toHaveLength(2);
});

const verse: CommentaryContext = {
	schema_version: 1,
	kind: "verse",
	edition_id: "ts2009",
	reference: {
		system_id: "davar-v1",
		kind: "verse",
		book_id: "genesis",
		chapter: 1,
		verse: 1,
	},
};

test("starter questions follow the passage the reader came from", () => {
	expect(starterQuestions(null, "en")).toEqual([
		{ key: "commentaryChat.starters.sonOfMan" },
		{ key: "commentaryChat.starters.sonOfGod" },
		{ key: "commentaryChat.starters.father" },
		{ key: "commentaryChat.starters.faith" },
	]);
	expect(starterQuestions(verse, "es")).toEqual([
		{
			key: "commentaryChat.starters.passage",
			params: { reference: "Génesis 1:1" },
		},
		{
			key: "commentaryChat.starters.passageShaul",
			params: { reference: "Génesis 1:1" },
		},
		{
			key: "commentaryChat.starters.passageContext",
			params: { reference: "Génesis 1:1" },
		},
	]);
	const word = {
		...verse,
		kind: "word" as const,
		token_index: 0,
		selected_text: " בְּרֵאשִׁית ",
	};
	const starters = starterQuestions(word, "he");
	expect(starters).toHaveLength(4);
	expect(starters[0]).toEqual({
		key: "commentaryChat.starters.word",
		params: { word: "בְּרֵאשִׁית", reference: "בראשית 1:1" },
	});
	expect(starterQuestions(verse, "en")[0].params?.reference).toBe(
		"Genesis 1:1",
	);
});

test("retry asks again the question that led to an answer", () => {
	const conversation: Conversation = {
		...thread,
		messages: [
			message("q1", "user", "First?"),
			message("a1", "assistant", "One."),
			message("q2", "user", "Second?"),
			message("a2", "assistant", "Two."),
		],
	};
	expect(retryQuestion(conversation, "a2")).toBe("Second?");
	expect(retryQuestion(conversation, "a1")).toBe("First?");
	expect(retryQuestion(conversation, "missing")).toBeNull();
});

test("the history list accepts only well-formed conversations", () => {
	expect(
		conversationSummaries({
			conversations: [
				{ id: "a", title: "Abba", updated_at: "2026-01-01" },
				{ id: 4, title: "broken" },
				null,
			],
		}),
	).toEqual([{ id: "a", title: "Abba", updated_at: "2026-01-01" } as never]);
	expect(conversationSummaries({ articles: [] })).toEqual([]);
	expect(conversationSummaries(null)).toEqual([]);
});

type Strings = { [key: string]: string | Strings };

const entries = (strings: Strings, prefix = "commentaryChat"): string[][] =>
	Object.entries(strings).flatMap(([key, value]) =>
		typeof value === "string"
			? [[`${prefix}.${key}`, ...(value.match(/\{\w+\}/g) ?? []).sort()]]
			: entries(value, `${prefix}.${key}`),
	);

test("English, Spanish and Hebrew name the same chat strings with the same placeholders", () => {
	const english = entries(en.commentaryChat).sort();
	expect(english.length).toBeGreaterThan(30);
	expect(entries(es.commentaryChat).sort()).toEqual(english);
	expect(entries(he.commentaryChat).sort()).toEqual(english);
	const keys = new Set(english.map(([key]) => key));
	for (const starter of [
		...starterQuestions(null, "en"),
		...starterQuestions(
			{ ...verse, kind: "word", selected_text: "light" },
			"en",
		),
	])
		expect(keys.has(starter.key)).toBe(true);
});

test("the chat store reveals an answer on its own timer and ignores stale replies", async () => {
	const store = createChatStore(1);
	let notified = 0;
	const unsubscribe = store.subscribe(() => {
		notified++;
	});
	store.dispatch({ type: "sent", requestId: "r1", question: "What is Abba?" });
	store.dispatch({
		type: "answered",
		requestId: "stale",
		conversation: thread,
	});
	expect(store.get().reply.kind).toBe("waiting");
	expect(notified).toBe(1);
	store.dispatch({ type: "answered", requestId: "r1", conversation: thread });
	expect(store.get().reply.kind).toBe("revealing");
	while (store.get().reply.kind === "revealing")
		await new Promise((resolve) => setTimeout(resolve, 2));
	expect(store.get().reply.kind).toBe("idle");
	expect(answerOf(store.get())).toBe(answerText);
	unsubscribe();
});
