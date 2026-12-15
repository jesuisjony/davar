import { afterEach, expect, jest, spyOn, test } from "bun:test";
import { thinkingInterval } from "@davar/shared/commentaryChat";
import { CLOSED_CAPABILITIES } from "@davar/shared/productCapabilities";
import { ProductApiError } from "@davar/shared/productClient";
import type {
	Account,
	ChatMessage,
	Citation,
	Conversation,
} from "@davar/shared/productContracts";
import { scriptureContext } from "@davar/shared/productContracts";
import type { ComponentProps } from "react";
import { VerseDisplay } from "../../components/VerseDisplay";
import { capabilitiesStore } from "../../hooks/useProductCapabilities";
import { translate } from "../../hooks/useTranslation";
import { productApi } from "../../services/productApi";
import { installTestDom } from "../../testDom";
import { useScreenNavigation } from "../reader/useScreenNavigation";
import { Commentary } from "./CommentaryScreen";

installTestDom("http://localhost:5300/commentary");
const { act, cleanup, fireEvent, render, waitFor, waitForElementToBeRemoved, within } = await import(
	"@testing-library/react"
);
let request = spyOn(productApi, "request");
let stream = spyOn(productApi, "stream");
afterEach(() => {
	cleanup();
	request.mockRestore();
	stream.mockRestore();
});
const enabled = {
	flags: {
		ai_provider_connections: false,
		ai_shared_openrouter: true,
		assemblies: false,
		commentary: true,
		account_sign_in: true,
	},
	ai: { available: true, shared_openrouter: true, providers: [] },
};
const account = { id: "reader", providers: ["email"] } as Account;
const publicArticle = {
	id: "public",
	title: "Public study",
	attribution: "Required credit",
};
async function serveRoutes(
	routes: Record<string, unknown>,
	failure = (path: string) => new Error(`Unexpected request ${path}`),
) {
	request = spyOn(productApi, "request").mockImplementation(async (path) => {
		if (path in routes) return routes[path] as never;
		throw failure(path);
	});
	await capabilitiesStore.refresh();
}
const props = { account };
const CommentaryScreen = Commentary;

test("account changes clear private conversations while retaining citation links on the active account", async () => {
	request = spyOn(productApi, "request").mockImplementation(async (path) => {
		if (path === "/capabilities") return enabled as never;
		if (path === "/provider_connections") return { connections: [] } as never;
		if (path === "/conversations")
			return {
				conversations: [{ id: "saved", title: "Saved consultation" }],
			} as never;
		return {
			id: "saved",
			messages: [
				{
					id: "answer",
					role: "assistant",
					content: "Private answer",
					citations: [
						{
							source_id: "shaul:section",
							source_url: "https://example.test/section",
							title: "Reviewed source",
							section_labels: ["Meaning"],
							revision: "fixture-v1",
							attribution: "Davar test fixture",
						} satisfies Citation,
					],
				},
			],
		} as never;
	});
	await capabilitiesStore.refresh();
	const ui = render(<CommentaryScreen {...props} />);
	fireEvent.click(ui.getByRole("button", { name: "History" }));
	const drawer = await waitFor(() =>
		ui.getByRole("dialog", { name: "History" }),
	);
	fireEvent.click(
		await waitFor(() =>
			within(drawer).getByRole("button", { name: "Saved consultation" }),
		),
	);
	await waitFor(() => expect(ui.getByText("Private answer")).toBeTruthy());
	expect(ui.queryByRole("dialog", { name: "History" })).toBeNull();
	fireEvent.click(ui.getByRole("button", { name: "Sources (1)" }));
	fireEvent.click(
		within(ui.getByRole("list", { name: "Sources" })).getByRole("button"),
	);
	const sheet = ui.getByRole("dialog", { name: "Reviewed source" });
	expect(
		within(sheet).getByText("Reviewed source — Meaning · Davar test fixture"),
	).toBeTruthy();
	expect(
		within(sheet)
			.getByRole("link", { name: "Open source" })
			.getAttribute("href"),
	).toBe("https://example.test/section");
	ui.rerender(<CommentaryScreen {...props} account={null} />);
	expect(ui.queryByText("Private answer")).toBeNull();
	expect(ui.queryByRole("button", { name: "Saved consultation" })).toBeNull();
	expect(ui.queryByRole("dialog")).toBeNull();
	expect(
		ui.getByRole("heading", { name: "What do you want to understand today?" }),
	).toBeTruthy();
});

test("logout retains public article navigation without fetching the library or runtime again", async () => {
	request = spyOn(productApi, "request").mockImplementation(async (path) => {
		if (path === "/capabilities") return enabled as never;
		if (path === "/provider_connections") return { connections: [] } as never;
		return {
			articles: [
				{
					id: "article",
					title: "Public article",
					attribution: "Required credit",
				},
			],
		} as never;
	});
	await capabilitiesStore.refresh();
	const ui = render(<CommentaryScreen {...props} />);
	fireEvent.click(ui.getByRole("button", { name: "More options" }));
	fireEvent.click(ui.getByRole("menuitem", { name: "Shaul’s articles" }));
	await waitFor(() => expect(ui.getByText("Public article")).toBeTruthy());
	ui.rerender(<CommentaryScreen {...props} account={null} />);
	expect(ui.getByText("Public article")).toBeTruthy();
	expect(ui.getByText("Required credit")).toBeTruthy();
	expect(ui.getByRole("button", { name: "Back to chat" })).toBeTruthy();
	expect(
		request.mock.calls.filter(([path]) => path === "/articles"),
	).toHaveLength(1);
	expect(
		request.mock.calls.filter(([path]) => path === "/capabilities"),
	).toHaveLength(2);
});

test("closed flags show attributed articles and no AI or provider controls", async () => {
	await serveRoutes({
		"/capabilities": CLOSED_CAPABILITIES,
		"/articles": { articles: [publicArticle] },
	});
	const ui = render(<CommentaryScreen {...props} />);
	await waitFor(() => expect(ui.getByText("Public study")).toBeTruthy());
	expect(ui.getByText("Required credit")).toBeTruthy();
	expect(ui.queryByRole("button", { name: "Send" })).toBeNull();
	expect(ui.queryByRole("button", { name: "Back to chat" })).toBeNull();
	expect(ui.queryByRole("button", { name: "Connect your AI" })).toBeNull();
	expect(ui.queryByLabelText("API key")).toBeNull();
	expect(
		request.mock.calls.some(([path]) => path === "/provider_connections"),
	).toBe(false);
});

test("AI errors explain themselves, offer a retry, and lead to public articles", async () => {
	await serveRoutes(
		{ "/capabilities": enabled, "/articles": { articles: [publicArticle] } },
		() => new Error("unavailable"),
	);
	stream = spyOn(productApi, "stream").mockImplementation(async () => {
		throw new Error("unavailable");
	});
	const ui = render(<CommentaryScreen {...props} />);
	ask(ui, "Study");
	const alert = await waitFor(() => ui.getByRole("alert"));
	expect(alert.textContent).toContain("AI is unavailable");
	expect(within(alert).getByRole("button", { name: "Retry" })).toBeTruthy();
	fireEvent.click(
		within(alert).getByRole("button", { name: "Read Shaul’s articles" }),
	);
	await waitFor(() => expect(ui.getByText("Public study")).toBeTruthy());
	expect(ui.queryByLabelText("Ask")).toBeNull();
});

test("approved API connections remain reachable when shared AI is disabled", async () => {
	const available = {
		flags: {
			ai_provider_connections: true,
			ai_shared_openrouter: false,
			assemblies: false,
			commentary: true,
			account_sign_in: true,
		},
		ai: { available: false, shared_openrouter: false, providers: ["claude"] },
	};
	await serveRoutes({
		"/capabilities": available,
		"/articles": { articles: [] },
		"/provider_connections": { connections: [] },
	});
	const ui = render(<CommentaryScreen {...props} />);
	fireEvent.click(
		await waitFor(() => ui.getByRole("button", { name: "Connect your AI" })),
	);
	const sheet = ui.getByRole("dialog", { name: "Connect your AI" });
	expect(within(sheet).getByLabelText("AI provider")).toBeTruthy();
	expect(ui.getAllByRole("option").map((option) => option.textContent)).toEqual(
		["claude"],
	);
	expect(
		ui.getByRole("button", { name: "Connect an AI provider" }),
	).toBeTruthy();
	expect(ui.queryByRole("button", { name: "Send" })).toBeNull();
});

test("AI-off articles render Markdown with tables, credits, RTL and safe links", async () => {
	const article = {
		id: "markdown",
		title: "Public study",
		locale: "he",
		attribution: "Original credit",
		source_url: "https://example.test/original",
		body: "# Study heading\n\n**Important**\n\n- First point\n\n| Word | Meaning |\n| --- | --- |\n| One | First |\n\n[Study link](https://example.test/source)\n\n<script>alert('unsafe')</script>\n\n[Unsafe](javascript:alert(1))",
	};
	await serveRoutes({
		"/capabilities": CLOSED_CAPABILITIES,
		"/articles": { articles: [article] },
		"/articles/markdown": article,
	});
	const ui = render(<CommentaryScreen {...props} />);
	await waitFor(() => expect(ui.getByText("Public study")).toBeTruthy());
	fireEvent.click(ui.getByRole("button", { name: "Read: Public study" }));
	await waitFor(() =>
		expect(ui.getByRole("heading", { name: "Study heading" })).toBeTruthy(),
	);
	expect(ui.container.querySelector("strong")?.textContent).toBe("Important");
	expect(ui.getByRole("listitem").textContent).toBe("First point");
	expect(ui.getByRole("table")).toBeTruthy();
	expect(ui.getByText("Original credit")).toBeTruthy();
	expect(
		ui
			.getByRole("heading", { name: "Study heading" })
			.parentElement?.getAttribute("dir"),
	).toBe("rtl");
	const link = ui.getByRole("link", { name: "Study link" });
	expect(link.getAttribute("href")).toBe("https://example.test/source");
	expect(link.getAttribute("rel")).toBe("noreferrer");
	expect(ui.container.querySelector("script")).toBeNull();
	expect(ui.getByText("Unsafe").getAttribute("href")).not.toContain(
		"javascript:",
	);
	expect(ui.queryByRole("button", { name: "Send" })).toBeNull();
});

test("a question is sent with the reader's interface language", async () => {
	request = spyOn(productApi, "request").mockImplementation(async (path) => {
		if (path === "/capabilities") return enabled as never;
		if (path === "/provider_connections") return { connections: [] } as never;
		if (path === "/conversations") return { id: "new" } as never;
		return { id: "new", title: "", messages: [] } as never;
	});
	stream = spyOn(productApi, "stream").mockImplementation(async () => {});
	await capabilitiesStore.refresh();
	const ui = render(<CommentaryScreen {...props} language="es" />);
	fireEvent.change(ui.getByLabelText("Preguntar"), {
		target: { value: "¿Qué es Abá?" },
	});
	fireEvent.click(ui.getByRole("button", { name: "Enviar" }));
	await waitFor(() => expect(stream.mock.calls).toHaveLength(1));
	const [path, body] = stream.mock.calls[0];
	expect(path).toBe("/conversations/new/messages");
	expect((body as { locale: string }).locale).toBe("es");
});

function ChatHost(overrides: Partial<ComponentProps<typeof CommentaryScreen>>) {
	return <CommentaryScreen {...props} {...overrides} />;
}

const source = {
	source_id: "shaul:section",
	source_url: "https://example.test/section",
	title: "Reviewed source",
	section_labels: ["Meaning"],
	revision: "fixture-v1",
	attribution: "Davar test fixture",
} satisfies Citation;

const said = (
	id: string,
	role: ChatMessage["role"],
	content: string,
	citations: Citation[] | null = null,
): ChatMessage => ({
	id,
	role,
	content,
	citations,
	state: "complete",
	generation: {},
});

const longAnswer =
	"Abba is the Aramaic word a child uses for a father, and Yeshua prays with it in the garden, so the reader hears trust and nearness rather than distance. Shaul reads it as the cry the Spirit puts in the mouth of every adopted child, the same word repeated in every assembly that prays.";

function threadWith(answer: string, citations: Citation[] | null = null) {
	return {
		id: "c1",
		title: "What is Abba?",
		messages: [
			said("q1", "user", "What is Abba?"),
			said("a1", "assistant", answer, citations),
		],
	} satisfies Conversation;
}

function gate() {
	const control = {
		open: (_value: unknown) => {},
		fail: (_error: unknown) => {},
	};
	const promise = new Promise<unknown>((resolve, reject) => {
		control.open = resolve;
		control.fail = reject;
	});
	return { promise, ...control };
}

function serveChat(
	answer: (attempt: number) => Promise<unknown>,
	conversation: Conversation = threadWith(longAnswer),
	capabilities: unknown = enabled,
	deltas: string[] = [],
) {
	let attempts = 0;
	request = spyOn(productApi, "request").mockImplementation(
		async (path, options) => {
			if (path === "/capabilities") return capabilities as never;
			if (path === "/provider_connections") return { connections: [] } as never;
			if (path === "/articles") return { articles: [] } as never;
			if (path === "/conversations")
				return (
					options?.method === "POST" ? { id: "c1" } : { conversations: [] }
				) as never;
			if (path === "/conversations/c1") return conversation as never;
			throw new Error(`Unexpected request ${path}`);
		},
	);
	stream = spyOn(productApi, "stream").mockImplementation(
		async (path, _body, onEvent) => {
			if (path !== "/conversations/c1/messages")
				throw new Error(`Unexpected stream ${path}`);
			onEvent({ event: "thinking", data: {} });
			const attempt = ++attempts;
			for (const text of deltas) onEvent({ event: "delta", data: { text } });
			await answer(attempt);
		},
	);
}

const sentBodies = () =>
	stream.mock.calls.map(
		([, body]) => body as { content: string; replace_last?: boolean },
	);

const questionsSent = () => sentBodies().map(({ content }) => content);

async function answeredChat() {
	serveChat(async () => ({}), threadWith("Abba means father."));
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	return ui;
}

const editLastQuestion = async (ui: ReturnType<typeof render>) =>
	fireEvent.click(
		await waitFor(() => ui.getByRole("button", { name: "Edit question" })),
	);

const ask = (ui: ReturnType<typeof render>, question: string) => {
	fireEvent.change(ui.getByLabelText("Ask"), {
		target: { value: question },
	});
	fireEvent.click(ui.getByRole("button", { name: "Send" }));
};

test("a question shows at once, waits behind a typing indicator, then the answer is revealed word by word", async () => {
	const reply = gate();
	serveChat(() => reply.promise);
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	await waitFor(() =>
		expect(ui.getByRole("status").textContent).toBe("Searching in Shaul…"),
	);
	expect(ui.getByText("What is Abba?", { selector: "p" })).toBeTruthy();
	expect(ui.queryByRole("article", { name: "Davar" })).toBeNull();
	expect((ui.getByLabelText("Ask") as HTMLTextAreaElement).value).toBe("");
	expect(ui.getByRole("button", { name: "Stop" })).toBeTruthy();
	expect(ui.queryByRole("button", { name: "Send" })).toBeNull();

	reply.open({ id: "a1" });
	await waitFor(() =>
		expect(ui.getByRole("article", { name: "Davar" })).toBeTruthy(),
	);
	const firstGlimpse =
		ui.getByRole("article", { name: "Davar" }).textContent ?? "";
	expect(ui.queryByRole("status")).toBeNull();
	await waitFor(
		() =>
			expect(ui.getByRole("article", { name: "Davar" }).textContent).toContain(
				longAnswer,
			),
		{ timeout: 4000 },
	);
	expect(firstGlimpse.length).toBeGreaterThan(0);
	expect(longAnswer.startsWith(firstGlimpse)).toBe(true);
	expect(firstGlimpse.length).toBeLessThan(longAnswer.length);
	expect(ui.getByRole("button", { name: "Send" })).toBeTruthy();
	expect(questionsSent()).toEqual(["What is Abba?"]);
});

test("while Davar thinks, the indicator moves through study phrases and starts over", async () => {
	serveChat(() => gate().promise);
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	jest.useFakeTimers();
	try {
		ask(ui, "What is Abba?");
		const shown: (string | null)[] = [];
		for (let step = 0; step < 7; step++) {
			shown.push(ui.getByRole("status").textContent);
			act(() => {
				jest.advanceTimersByTime(thinkingInterval);
			});
		}
		expect(shown).toEqual([
			"Searching in Shaul…",
			"Connecting the dots…",
			"Inquiring in the texts…",
			"A bit of midrash here and there…",
			"Tracing the Hebrew roots…",
			"Weighing the context…",
			"Searching in Shaul…",
		]);
	} finally {
		jest.useRealTimers();
	}
});

test("citation markers become numbered chips that open their source", async () => {
	serveChat(
		async () => ({ id: "a1" }),
		threadWith("Abba means father [1] and Shaul repeats it [2].", [
			{ ...source, excerpt: "Abba is the cry of the adopted child." },
		]),
	);
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	const chip = await waitFor(() =>
		ui.getByRole("button", { name: "Source 1: Reviewed source — Meaning" }),
	);
	expect(chip.textContent).toBe("1");
	await waitFor(() =>
		expect(ui.getByRole("button", { name: "Sources (1)" })).toBeTruthy(),
	);
	expect(ui.getByRole("article", { name: "Davar" }).textContent).toContain(
		"repeats it \u200e[2].",
	);
	expect(ui.queryAllByRole("link")).toHaveLength(0);
	fireEvent.click(
		ui.getByRole("button", { name: "Source 1: Reviewed source — Meaning" }),
	);
	const sheet = ui.getByRole("dialog", { name: "Reviewed source" });
	expect(
		within(sheet).getByText("Abba is the cry of the adopted child."),
	).toBeTruthy();
	const link = within(sheet).getByRole("link", { name: "Open source" });
	expect(link.getAttribute("href")).toBe("https://example.test/section");
	expect(link.getAttribute("target")).toBe("_blank");
	expect(link.getAttribute("rel")).toBe("noreferrer");
	fireEvent.keyDown(sheet, { key: "Escape" });
	expect(ui.queryByRole("dialog", { name: "Reviewed source" })).toBeNull();
});

test("citation excerpts render Hebrew bold spans and keep embedded HTML inert", async () => {
	serveChat(
		async () => ({ id: "a1" }),
		threadWith("A definition [1].", [
			{
				...source,
				excerpt: '**(אל)** como poder, **(אלוה)** <img src="unsafe">',
			},
		]),
	);
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What does this mean?");
	fireEvent.click(
		await waitFor(() =>
			ui.getByRole("button", { name: "Source 1: Reviewed source — Meaning" }),
		),
	);
	const sheet = ui.getByRole("dialog", { name: "Reviewed source" });
	const excerpt = sheet.querySelector("blockquote");
	expect(excerpt?.dir).toBe("auto");
	expect(excerpt?.textContent).toContain("(אל) como poder, (אלוה)");
	expect(excerpt?.textContent).not.toContain("**");
	expect(
		Array.from(sheet.querySelectorAll("strong"), (node) => node.textContent),
	).toEqual(["(אל)", "(אלוה)"]);
	expect(sheet.querySelector("img")).toBeNull();
});

test("Enter sends the question and Shift+Enter keeps writing", async () => {
	serveChat(async () => ({ id: "a1" }));
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	const field = ui.getByLabelText("Ask");
	fireEvent.keyDown(field, { key: "Enter" });
	expect(
		(ui.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled,
	).toBe(true);
	fireEvent.change(field, { target: { value: "What is Abba?" } });
	fireEvent.keyDown(field, { key: "Enter", shiftKey: true });
	await new Promise((resolve) => setTimeout(resolve, 20));
	expect(questionsSent()).toEqual([]);
	fireEvent.keyDown(field, { key: "Enter" });
	await waitFor(() => expect(questionsSent()).toEqual(["What is Abba?"]));
});

test("stopping a wait gives the question back and ignores the late answer", async () => {
	const reply = gate();
	serveChat(() => reply.promise);
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	fireEvent.click(
		await waitFor(() => ui.getByRole("button", { name: "Stop" })),
	);
	expect((ui.getByLabelText("Ask") as HTMLTextAreaElement).value).toBe(
		"What is Abba?",
	);
	expect(ui.queryByRole("status")).toBeNull();
	expect(ui.queryByText("What is Abba?", { selector: "p" })).toBeNull();
	reply.open({ id: "a1" });
	await waitFor(() =>
		expect(
			request.mock.calls.some(([path]) => path === "/conversations/c1"),
		).toBe(true),
	);
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(ui.queryByRole("article", { name: "Davar" })).toBeNull();
	expect(
		ui.getByRole("heading", { name: "What do you want to understand today?" }),
	).toBeTruthy();
});

test("stopping a reveal shows the whole answer at once", async () => {
	serveChat(async () => ({ id: "a1" }));
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	await waitFor(() =>
		expect(ui.getByRole("article", { name: "Davar" })).toBeTruthy(),
	);
	fireEvent.click(ui.getByRole("button", { name: "Stop" }));
	expect(ui.getByRole("article", { name: "Davar" }).textContent).toContain(
		longAnswer,
	);
	expect(ui.getByRole("button", { name: "Send" })).toBeTruthy();
});

test("a used free consultation explains the limit and leads to Shaul’s articles", async () => {
	serveChat(async () => {
		throw new ProductApiError("provider_connection_required", 402);
	});
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	await waitFor(() =>
		expect(
			ui.getByRole("heading", { name: "Your free consultation is used" }),
		).toBeTruthy(),
	);
	expect(ui.getByText("What is Abba?", { selector: "p" })).toBeTruthy();
	expect(ui.queryByRole("status")).toBeNull();
	expect(ui.queryByRole("button", { name: "Connect your AI" })).toBeNull();
	fireEvent.click(ui.getByRole("button", { name: "Read Shaul’s articles" }));
	await waitFor(() =>
		expect(ui.getByRole("button", { name: "Back to chat" })).toBeTruthy(),
	);
	expect(ui.queryByLabelText("Ask")).toBeNull();
	fireEvent.click(ui.getByRole("button", { name: "Back to chat" }));
	expect(ui.getByLabelText("Ask")).toBeTruthy();
});

test("with provider connections on, the quota notice leads to connecting an AI", async () => {
	serveChat(
		async () => {
			throw new ProductApiError("provider_connection_required", 402);
		},
		threadWith(longAnswer),
		{
			...enabled,
			flags: { ...enabled.flags, ai_provider_connections: true },
			ai: { ...enabled.ai, providers: ["claude"] },
		},
	);
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	const quota = await waitFor(() =>
		ui.getByRole("region", { name: "Your free consultation is used" }),
	);
	fireEvent.click(
		within(quota).getByRole("button", { name: "Connect your AI" }),
	);
	const sheet = ui.getByRole("dialog", { name: "Connect your AI" });
	expect(within(sheet).getByLabelText("AI provider")).toBeTruthy();
	expect(within(sheet).getByLabelText("API key")).toBeTruthy();
});

test("a rate limit keeps the question and retries it on request", async () => {
	serveChat(async (attempt) => {
		if (attempt === 1) throw new ProductApiError("rate_limited", 429);
		return { id: "a1" };
	});
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	const alert = await waitFor(() => ui.getByRole("alert"));
	expect(alert.textContent).toContain(
		"Davar is busy. Wait a moment, then try again.",
	);
	expect(ui.getByText("What is Abba?", { selector: "p" })).toBeTruthy();
	fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));
	await waitFor(
		() =>
			expect(ui.getByRole("article", { name: "Davar" }).textContent).toContain(
				longAnswer,
			),
		{ timeout: 4000 },
	);
	expect(ui.queryByRole("alert")).toBeNull();
	expect(questionsSent()).toEqual(["What is Abba?", "What is Abba?"]);
});

test("negative feedback sends the answer ID and note once, then the confirmation disappears", async () => {
	const thread = threadWith("Abba means father.", [source]);
	thread.messages[1].generation = { prompt_version: "test-v1" };
	serveChat(async () => ({}), thread);
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	const down = await waitFor(() =>
		ui.getByRole("button", { name: "Not helpful" }),
	);
	fireEvent.click(down);
	expect(down.getAttribute("aria-pressed")).toBe("true");
	const answer = within(ui.getByRole("article"));
	fireEvent.change(answer.getByLabelText("What should be better?"), {
		target: { value: "  Explain the source.  " },
	});
	request.mockResolvedValueOnce({ ok: true });
	fireEvent.click(answer.getByRole("button", { name: "Send" }));
	await waitFor(() =>
		expect(answer.getByText("Thanks, feedback sent")).toBeTruthy(),
	);
	await waitForElementToBeRemoved(
		() => answer.queryByText("Thanks, feedback sent"),
		{ timeout: 3500 },
	);
	expect(answer.queryByRole("button", { name: "Not helpful" })).toBeNull();
	expect(answer.queryByRole("button", { name: "Write feedback" })).toBeNull();
	expect(
		request.mock.calls.filter(([path]) => path === "/answer-feedback"),
	).toEqual([
		[
			"/answer-feedback",
			{
				method: "POST",
				body: {
					message_id: "a1",
					rating: "down",
					text: "Explain the source.",
					locale: "en",
					platform: "web",
					app_version: expect.any(String),
					prompt_version: "test-v1",
				},
			},
		],
	]);
	expect(questionsSent()).toEqual(["What is Abba?"]);
});

test("cancel clears the rating and a text-only note survives a failed send", async () => {
	const ui = await answeredChat();
	fireEvent.click(
		await waitFor(() => ui.getByRole("button", { name: "Helpful" })),
	);
	const answer = within(ui.getByRole("article"));
	fireEvent.click(answer.getByRole("button", { name: "Cancel" }));
	fireEvent.click(answer.getByRole("button", { name: "Write feedback" }));
	const send = answer.getByRole("button", { name: "Send" });
	expect(send.hasAttribute("disabled")).toBe(true);
	const note = answer.getByLabelText("What should be better?");
	fireEvent.change(note, { target: { value: "More detail please" } });
	request.mockRejectedValueOnce(new Error("Offline"));
	fireEvent.click(send);
	await waitFor(() => expect(answer.getByRole("alert")).toBeTruthy());
	expect(answer.getByDisplayValue("More detail please")).toBeTruthy();
	request.mockResolvedValueOnce({ ok: true });
	fireEvent.click(send);
	await waitFor(() =>
		expect(answer.getByText("Thanks, feedback sent")).toBeTruthy(),
	);
	expect(request.mock.calls.at(-1)?.[1]?.body).toMatchObject({
		message_id: "a1",
		rating: null,
		text: "More detail please",
	});
});

test("Hebrew feedback follows the chat direction and accepts a thumb alone", async () => {
	serveChat(async () => ({}), threadWith("Abba means father."));
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost language="he" />);
	const label = (key: string) => translate("he", `commentaryChat.${key}`);
	fireEvent.change(ui.getByLabelText(label("composerLabel")), {
		target: { value: "What is Abba?" },
	});
	fireEvent.click(ui.getByRole("button", { name: label("send") }));
	const up = await waitFor(() =>
		ui.getByRole("button", { name: label("feedbackUp") }),
	);
	expect(up.closest("[dir]")?.getAttribute("dir")).toBe("rtl");
	fireEvent.click(up);
	const answer = within(ui.getByRole("article"));
	request.mockResolvedValueOnce({ ok: true });
	fireEvent.click(answer.getByRole("button", { name: label("feedbackSend") }));
	await waitFor(() =>
		expect(answer.getByText(label("feedbackSent"))).toBeTruthy(),
	);
	expect(request.mock.calls.at(-1)?.[1]?.body).toMatchObject({
		locale: "he",
		rating: "up",
		text: "",
	});
});

test("an answer can be copied and regenerated in place", async () => {
	const copied: string[] = [];
	const clipboard = spyOn(navigator.clipboard, "writeText").mockImplementation(
		async (text: string) => {
			copied.push(text);
		},
	);
	const ui = await answeredChat();
	fireEvent.click(
		await waitFor(() => ui.getByRole("button", { name: "Copy answer" })),
	);
	await waitFor(() =>
		expect(ui.getByRole("button", { name: "Copied" })).toBeTruthy(),
	);
	expect(copied).toEqual(["Abba means father."]);
	clipboard.mockRestore();
	fireEvent.click(ui.getByRole("button", { name: "Regenerate answer" }));
	await waitFor(() =>
		expect(questionsSent()).toEqual(["What is Abba?", "What is Abba?"]),
	);
	expect(sentBodies().map(({ replace_last }) => !!replace_last)).toEqual([
		false,
		true,
	]);
});

function expectSenderStack(list: HTMLElement, direction: "ltr" | "rtl") {
	expect(list.closest("[dir]")?.getAttribute("dir")).toBe(direction);
	expect(Array.from(list.classList)).toEqual(
		expect.arrayContaining(["flex", "flex-col", "items-end"]),
	);
}

test("starter questions follow the passage in Hebrew and fill the composer", async () => {
	serveChat(async () => ({ id: "a1" }));
	await capabilitiesStore.refresh();
	const ui = render(
		<ChatHost
			language="he"
			context={{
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
			}}
		/>,
	);
	expectSenderStack(ui.getByRole("list", { name: "שאלות מוצעות" }), "rtl");
	fireEvent.click(ui.getByRole("button", { name: "מה פירוש בראשית 1:1?" }));
	expect((ui.getByLabelText("שאלו") as HTMLTextAreaElement).value).toBe(
		"מה פירוש בראשית 1:1?",
	);
	expect(ui.getByRole("button", { name: "שליחה" })).toBeTruthy();
});

test("the thread follows new content until the reader scrolls up, then offers a jump to the latest", async () => {
	const ui = await answeredChat();
	const thread = (await waitFor(() =>
		ui.getByRole("article", { name: "Davar" }).closest("[aria-busy]"),
	)) as HTMLElement;
	Object.defineProperty(thread, "scrollHeight", {
		configurable: true,
		value: 1000,
	});
	Object.defineProperty(thread, "clientHeight", {
		configurable: true,
		value: 400,
	});
	fireEvent.change(ui.getByLabelText("Ask"), { target: { value: "F" } });
	expect(thread.scrollTop).toBe(1000);
	expect(ui.queryByRole("button", { name: "Jump to latest" })).toBeNull();

	thread.scrollTop = 100;
	fireEvent.scroll(thread);
	fireEvent.change(ui.getByLabelText("Ask"), { target: { value: "Fo" } });
	expect(thread.scrollTop).toBe(100);
	fireEvent.click(ui.getByRole("button", { name: "Jump to latest" }));
	expect(thread.scrollTop).toBe(1000);
	expect(ui.queryByRole("button", { name: "Jump to latest" })).toBeNull();
});

test("streamed text appears before the stored answer arrives and is announced politely", async () => {
	const reply = gate();
	serveChat(() => reply.promise, threadWith("Abba means father."), enabled, [
		"Abba ",
		"means ",
		"father.",
	]);
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	const draft = await waitFor(() => {
		const article = ui.getByRole("article", { name: "Davar" });
		expect(article.textContent).toBe("Abba means father.");
		return article;
	});
	expect(draft.getAttribute("aria-busy")).toBe("true");
	expect(ui.queryByRole("status")).toBeNull();
	expect(ui.getByRole("button", { name: "Stop" })).toBeTruthy();
	reply.open(undefined);
	await waitFor(() =>
		expect(ui.getByRole("button", { name: "Copy answer" })).toBeTruthy(),
	);
	expect(ui.getAllByRole("article", { name: "Davar" })).toHaveLength(1);
	expect(ui.container.querySelector('[aria-live="polite"]')).toBeTruthy();
});

test("the last question can be edited and resent in place of the last exchange", async () => {
	const ui = await answeredChat();
	await editLastQuestion(ui);
	const field = ui.getByLabelText("Ask") as HTMLTextAreaElement;
	expect(field.value).toBe("What is Abba?");
	expect(ui.getByText("Editing your last question")).toBeTruthy();
	fireEvent.change(field, { target: { value: "What is Imma?" } });
	fireEvent.keyDown(field, { key: "Enter" });
	await waitFor(() =>
		expect(
			sentBodies().map(({ content, replace_last }) => [
				content,
				!!replace_last,
			]),
		).toEqual([
			["What is Abba?", false],
			["What is Imma?", true],
		]),
	);
	expect(ui.queryByText("Editing your last question")).toBeNull();
});

test("editing can be cancelled without sending", async () => {
	const ui = await answeredChat();
	await editLastQuestion(ui);
	fireEvent.click(ui.getByRole("button", { name: "Cancel" }));
	expect((ui.getByLabelText("Ask") as HTMLTextAreaElement).value).toBe("");
	expect(questionsSent()).toEqual(["What is Abba?"]);
});

function channel(hex: string): number[] {
	const value = Number.parseInt(hex.slice(1), 16);
	return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function luminance(hex: string): number {
	const linear = channel(hex).map((part) => {
		const s = part / 255;
		return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrast(foreground: string, background: string): number {
	const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
		(a, b) => b - a,
	);
	return (lighter! + 0.05) / (darker! + 0.05);
}

function themeBlock(css: string, start: string): string {
	const at = css.indexOf(start);
	return css.slice(at, css.indexOf("}", at));
}

function token(block: string, name: string): string {
	const match = block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`));
	if (!match?.[1]) throw new Error(`missing ${name}`);
	return match[1];
}

test("the ask box is darker than the chat background in both themes", async () => {
	serveChat(async () => ({}), threadWith("Abba means father."));
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	const field = ui.getByLabelText("Ask");
	expect(field.parentElement?.className).toContain("bg-[var(--ask-field)]");
	expect(field.className).toContain("placeholder:text-[var(--ask-placeholder)]");
	const css = await Bun.file(
		new URL("../../../styles/theme.css", import.meta.url),
	).text();
	for (const start of [":root {", "&.dark {"]) {
		const block = themeBlock(css, start);
		const fieldColor = token(block, "--ask-field");
		const placeholder = token(block, "--ask-placeholder");
		const ink = token(block, "--text-primary");
		expect(luminance(fieldColor)).toBeLessThan(luminance(token(block, "--background")));
		expect(contrast(ink, fieldColor)).toBeGreaterThan(7);
		expect(contrast(placeholder, fieldColor)).toBeGreaterThan(4.5);
	}
});

test("follow-up chips use the Spanish answer under an English interface", async () => {
	const conversation = threadWith("Abá es el Padre [1].", [source]);
	conversation.messages[1]!.generation = { locale: "es" };
	serveChat(async () => ({}), conversation);
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	const followUps = await waitFor(() =>
		ui.getByRole("list", { name: "Suggested follow-ups" }),
	);
	expect(
		within(followUps).getByRole("button", {
			name: "¿Qué más enseña «Reviewed source»?",
		}),
	).toBeTruthy();
});

test("suggested follow-ups after an answer ask the next question", async () => {
	serveChat(async () => ({}), threadWith("Abba means father [1].", [source]));
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	const followUps = await waitFor(() =>
		ui.getByRole("list", { name: "Suggested follow-ups" }),
	);
	expectSenderStack(followUps, "ltr");
	fireEvent.click(
		within(followUps).getByRole("button", {
			name: "What else does “Reviewed source” teach?",
		}),
	);
	await waitFor(() =>
		expect(questionsSent()).toEqual([
			"What is Abba?",
			"What else does “Reviewed source” teach?",
		]),
	);
});

test("a new chat clears the thread and starts from the passage again", async () => {
	const ui = await answeredChat();
	await waitFor(() =>
		expect(ui.getByRole("button", { name: "Copy answer" })).toBeTruthy(),
	);
	fireEvent.click(ui.getAllByRole("button", { name: "New conversation" })[0]);
	expect(ui.queryByRole("article", { name: "Davar" })).toBeNull();
	expect(
		ui.getByRole("heading", { name: "What do you want to understand today?" }),
	).toBeTruthy();
	expect(document.activeElement).toBe(ui.getByLabelText("Ask"));
});

test("a reader without an account starts a guest session by sending the first question", async () => {
	const calls: string[] = [];
	const signedInCapabilities = gate();
	request = spyOn(productApi, "request").mockImplementation(
		async (path, options) => {
			calls.push(`${options?.method ?? "GET"} ${path}`);
			if (path === "/capabilities")
				return (
					productApi.authenticated()
						? await signedInCapabilities.promise
						: enabled
				) as never;
			if (path === "/auth/guest") return { token: "guest-token" } as never;
			if (path === "/account") return { id: "guest", providers: [] } as never;
			if (path === "/conversations") return { id: "c1" } as never;
			if (path === "/conversations/c1")
				return threadWith("Abba means father.") as never;
			throw new Error(`Unexpected request ${path}`);
		},
	);
	stream = spyOn(productApi, "stream").mockImplementation(async () => {});
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost account={null} />);
	expect(
		ui.queryByRole("button", { name: "Start free consultation" }),
	).toBeNull();
	expect(ui.queryByText("Sign in")).toBeNull();
	ask(ui, "What is Abba?");
	await waitFor(() =>
		expect(ui.getByRole("button", { name: "Copy answer" })).toBeTruthy(),
	);
	signedInCapabilities.open(enabled);
	expect(calls.filter((call) => call !== "GET /capabilities")).toEqual([
		"POST /auth/guest",
		"GET /account",
		"POST /conversations",
		"GET /conversations/c1",
	]);
	await productApi.setSession(null, null);
});

test("the chat carries none of the old page chrome and names the passage in the reader's language", async () => {
	serveChat(async () => ({}));
	await capabilitiesStore.refresh();
	const ui = render(
		<ChatHost
			language="es"
			context={{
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
			}}
		/>,
	);
	expect(ui.getByText("Génesis 1:1", { selector: "header p" })).toBeTruthy();
	for (const leftover of [
		"Commentary",
		"Start free consultation",
		"Linked identities",
		"Sign out",
		"genesis 1:1 · ts2009",
		"Return to AI chat",
	])
		expect(ui.queryByText(leftover)).toBeNull();
	expect(ui.queryByRole("heading", { level: 1 })).toBeNull();
	expect(ui.container.textContent).not.toContain("OpenRouter");
	fireEvent.click(ui.getByRole("button", { name: "Más opciones" }));
	const menu = ui.getByRole("menu");
	expect(
		within(menu)
			.getAllByRole("menuitem")
			.map((item) => item.textContent),
	).toEqual(["Artículos de Shaul"]);
	fireEvent.keyDown(menu, { key: "Escape" });
	expect(ui.queryByRole("menu")).toBeNull();
});

test("starting a new chat keeps the previous conversation in history", async () => {
	const ui = await answeredChat();
	await waitFor(() =>
		expect(ui.getByRole("button", { name: "Copy answer" })).toBeTruthy(),
	);
	fireEvent.click(ui.getAllByRole("button", { name: "New conversation" })[0]);
	expect(
		within(ui.getByRole("navigation", { name: "Conversation history" })).getByRole(
			"button",
			{ name: "What is Abba?" },
		),
	).toBeTruthy();
});

test("signed-out history drawer opens without requesting private conversations", async () => {
	await serveRoutes({ "/capabilities": enabled });
	const ui = render(<ChatHost account={null} />);
	fireEvent.click(ui.getByRole("button", { name: "History" }));
	expect(ui.getByRole("dialog", { name: "History" })).toBeTruthy();
	expect(
		request.mock.calls.filter(([path]) => path === "/conversations"),
	).toHaveLength(0);
});

test("provider sheet requires api key and model id before enabling submit", async () => {
	const available = {
		...enabled,
		flags: { ...enabled.flags, ai_provider_connections: true },
		ai: { available: false, shared_openrouter: false, providers: ["openai"] },
	};
	await serveRoutes({
		"/capabilities": available,
		"/articles": { articles: [] },
		"/provider_connections": { connections: [] },
	});
	const ui = render(<CommentaryScreen {...props} />);
	fireEvent.click(
		await waitFor(() => ui.getByRole("button", { name: "Connect your AI" })),
	);
	const sheet = ui.getByRole("dialog", { name: "Connect your AI" });
	const submit = within(sheet).getByRole("button", {
		name: "Connect an AI provider",
	}) as HTMLButtonElement;
	expect(submit.disabled).toBe(true);
	fireEvent.change(within(sheet).getByLabelText("API key"), {
		target: { value: "sk-test" },
	});
	expect(submit.disabled).toBe(true);
	fireEvent.change(within(sheet).getByLabelText("Model ID"), {
		target: { value: "gpt-4o-mini" },
	});
	expect(submit.disabled).toBe(false);
});

test("only the verse icon attaches a verse, until new chat or navigation", async () => {
	await serveRoutes({
		"/capabilities": enabled,
		"/conversations": { conversations: [] },
	});
	stream = spyOn(productApi, "stream");
	function Reader() {
		const nav = useScreenNavigation();
		return (
			<>
				<button type="button" onClick={() => nav.handleOpenScreen("verse")}>Verse</button>
				<button type="button" onClick={() => nav.handleOpenScreen("commentary")}>
					Commentary
				</button>
				{nav.currentScreen === "commentary" ? (
					<ChatHost context={nav.commentaryContext} />
				) : (
					<VerseDisplay
						language="en"
						book="Genesis"
						chapter={2}
						verseNumber={1}
						verseRef="Genesis 2:1"
						bookName="Genesis"
						bookNameHebrew="בראשית"
						words={[]}
						hebrewText=""
						translation=""
						onWordClick={() => {}}
						onCommentary={() =>
							nav.openVerseCommentary(
								scriptureContext({
									bookId: "Genesis",
									chapter: 2,
									verse: 1,
									edition: "oe",
								}),
							)
						}
					/>
				)}
			</>
		);
	}
	const ui = render(<Reader />);
	const press = (name: string) =>
		fireEvent.click(ui.getAllByRole("button", { name })[0]);
	const home = () => {
		expect(ui.queryByText("Genesis 2:1")).toBeNull();
		expect(ui.getByText("What is the Son of Man?")).toBeTruthy();
		expect((ui.getByLabelText("Ask") as HTMLTextAreaElement).value).toBe("");
	};
	press("Commentary");
	home();
	press("Verse");
	press("Open Commentary with this verse");
	expect(ui.getByText("Genesis 2:1")).toBeTruthy();
	expect((ui.getByLabelText("Ask") as HTMLTextAreaElement).value).toBe("");
	press("What does Genesis 2:1 mean?");
	press("New conversation");
	home();
	press("Verse");
	press("Open Commentary with this verse");
	press("Verse");
	press("Commentary");
	home();
	expect(stream).not.toHaveBeenCalled();
});
