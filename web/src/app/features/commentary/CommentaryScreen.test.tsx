import { afterEach, expect, spyOn, test } from "bun:test";
import { ProductApiError } from "@davar/shared/productClient";
import { CLOSED_CAPABILITIES } from "@davar/shared/productCapabilities";
import type {
	Account,
	ChatMessage,
	Citation,
	Conversation,
} from "@davar/shared/productContracts";
import { type ComponentProps, useState } from "react";
import { capabilitiesStore } from "../../hooks/useProductCapabilities";
import { productApi } from "../../services/productApi";
import { installTestDom } from "../../testDom";
import { CommentaryScreen } from "./CommentaryScreen";

installTestDom("http://localhost:5300/commentary");
const { cleanup, fireEvent, render, waitFor, within } = await import(
	"@testing-library/react"
);
let request = spyOn(productApi, "request");
afterEach(() => {
	cleanup();
	request.mockRestore();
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
const props = {
	account,
	busy: false,
	run: async (action: () => Promise<void>) => {
		await action();
	},
	signIn: <p>Sign in</p>,
	prompt: "",
	setPrompt: () => {},
};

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
	await waitFor(() =>
		expect(ui.getByRole("button", { name: "Saved consultation" })).toBeTruthy(),
	);
	fireEvent.click(ui.getByRole("button", { name: "Saved consultation" }));
	await waitFor(() => expect(ui.getByText("Private answer")).toBeTruthy());
	expect(ui.getByRole("link").getAttribute("href")).toBe(
		"https://example.test/section",
	);
	expect(ui.getByRole("link").textContent).toBe("[1] Reviewed source — Meaning");
	ui.rerender(<CommentaryScreen {...props} account={null} />);
	expect(ui.queryByText("Private answer")).toBeNull();
	expect(ui.queryByRole("button", { name: "Saved consultation" })).toBeNull();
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
	fireEvent.click(ui.getByRole("button", { name: "Shaul’s articles" }));
	await waitFor(() => expect(ui.getByText("Public article")).toBeTruthy());
	ui.rerender(<CommentaryScreen {...props} account={null} />);
	expect(ui.getByText("Public article")).toBeTruthy();
	expect(ui.getByText("Required credit")).toBeTruthy();
	expect(ui.getByRole("button", { name: "Return to AI chat" })).toBeTruthy();
	expect(
		request.mock.calls.filter(([path]) => path === "/articles"),
	).toHaveLength(1);
	expect(
		request.mock.calls.filter(([path]) => path === "/capabilities"),
	).toHaveLength(2);
});

test("closed flags show attributed articles and no AI or provider controls", async () => {
	request = spyOn(productApi, "request").mockImplementation(async (path) => {
		if (path === "/capabilities") return CLOSED_CAPABILITIES as never;
		if (path === "/articles")
			return {
				articles: [
					{
						id: "public",
						title: "Public study",
						attribution: "Required credit",
					},
				],
			} as never;
		throw new Error(`Unexpected request ${path}`);
	});
	await capabilitiesStore.refresh();
	const ui = render(<CommentaryScreen {...props} />);
	await waitFor(() => expect(ui.getByText("Public study")).toBeTruthy());
	expect(ui.getByText("Required credit")).toBeTruthy();
	expect(ui.queryByRole("button", { name: "Send" })).toBeNull();
	expect(ui.queryByRole("button", { name: "Return to AI chat" })).toBeNull();
	expect(ui.queryByLabelText("API key")).toBeNull();
	expect(
		request.mock.calls.some(([path]) => path === "/provider_connections"),
	).toBe(false);
});

test("AI errors switch to public articles with useful feedback", async () => {
	request = spyOn(productApi, "request").mockImplementation(async (path) => {
		if (path === "/capabilities") return enabled as never;
		if (path === "/articles")
			return {
				articles: [
					{
						id: "public",
						title: "Public study",
						attribution: "Required credit",
					},
				],
			} as never;
		throw new Error("unavailable");
	});
	await capabilitiesStore.refresh();
	const ui = render(<CommentaryScreen {...props} prompt="Study" />);
	fireEvent.click(ui.getByRole("button", { name: "Send" }));
	await waitFor(() => expect(ui.getByText("Public study")).toBeTruthy());
	expect(ui.getByRole("status").textContent).toContain("AI is unavailable");
	expect(ui.queryByLabelText("Ask Davar")).toBeNull();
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
	request = spyOn(productApi, "request").mockImplementation(async (path) => {
		if (path === "/capabilities") return available as never;
		if (path === "/articles") return { articles: [] } as never;
		if (path === "/provider_connections") return { connections: [] } as never;
		throw new Error(`Unexpected request ${path}`);
	});
	await capabilitiesStore.refresh();
	const ui = render(<CommentaryScreen {...props} />);
	await waitFor(() => expect(ui.getByLabelText("AI provider")).toBeTruthy());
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
	request = spyOn(productApi, "request").mockImplementation(async (path) => {
		if (path === "/capabilities") return CLOSED_CAPABILITIES as never;
		if (path === "/articles") return { articles: [article] } as never;
		if (path === "/articles/markdown") return article as never;
		throw new Error(`Unexpected request ${path}`);
	});
	await capabilitiesStore.refresh();
	const ui = render(<CommentaryScreen {...props} />);
	await waitFor(() => expect(ui.getByText("Public study")).toBeTruthy());
	fireEvent.click(ui.getByRole("button", { name: "Read" }));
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
	await capabilitiesStore.refresh();
	const ui = render(<CommentaryScreen {...props} language="es" prompt="¿Qué es Abá?" />);
	fireEvent.click(ui.getByRole("button", { name: "Enviar" }));
	await waitFor(() =>
		expect(request.mock.calls.some(([path]) => path === "/conversations/new/messages")).toBe(true),
	);
	const [, options] = request.mock.calls.find(([path]) => path === "/conversations/new/messages")!;
	expect((options as { body: { locale: string } }).body.locale).toBe("es");
});

function ChatHost(overrides: Partial<ComponentProps<typeof CommentaryScreen>>) {
	const [prompt, setPrompt] = useState("");
	return (
		<CommentaryScreen
			{...props}
			{...overrides}
			prompt={prompt}
			setPrompt={setPrompt}
		/>
	);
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
			if (path === "/conversations/c1/messages")
				return (await answer(++attempts)) as never;
			if (path === "/conversations/c1") return conversation as never;
			throw new Error(`Unexpected request ${path}`);
		},
	);
}

const questionsSent = () =>
	request.mock.calls
		.filter(([path]) => path === "/conversations/c1/messages")
		.map(
			([, options]) => (options as { body: { content: string } }).body.content,
		);

const ask = (ui: ReturnType<typeof render>, question: string) => {
	fireEvent.change(ui.getByLabelText("Ask Davar"), {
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
	await waitFor(() => expect(ui.getByText("Davar is writing…")).toBeTruthy());
	expect(ui.getByText("What is Abba?", { selector: "p" })).toBeTruthy();
	expect((ui.getByLabelText("Ask Davar") as HTMLTextAreaElement).value).toBe(
		"",
	);
	expect(ui.getByRole("button", { name: "Stop" })).toBeTruthy();
	expect(ui.queryByRole("button", { name: "Send" })).toBeNull();

	reply.open({ id: "a1" });
	await waitFor(() =>
		expect(ui.getByRole("article", { name: "Davar" })).toBeTruthy(),
	);
	const firstGlimpse =
		ui.getByRole("article", { name: "Davar" }).textContent ?? "";
	expect(ui.queryByText("Davar is writing…")).toBeNull();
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

test("citation markers become numbered chips that open their source", async () => {
	serveChat(
		async () => ({ id: "a1" }),
		threadWith("Abba means father [1] and Shaul repeats it [2].", [source]),
	);
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	const chip = await waitFor(() =>
		ui.getByRole("link", { name: "Source 1: Reviewed source — Meaning" }),
	);
	expect(chip.textContent).toBe("1");
	expect(chip.getAttribute("href")).toBe("https://example.test/section");
	expect(chip.getAttribute("target")).toBe("_blank");
	expect(chip.getAttribute("rel")).toBe("noreferrer");
	await waitFor(() =>
		expect(
			ui
				.getByRole("link", { name: "[1] Reviewed source — Meaning" })
				.getAttribute("href"),
		).toBe("https://example.test/section"),
	);
	expect(ui.getByRole("article", { name: "Davar" }).textContent).toContain(
		"repeats it \u200e[2].",
	);
	expect(ui.getAllByRole("link")).toHaveLength(2);
});

test("Enter sends the question and Shift+Enter keeps writing", async () => {
	serveChat(async () => ({ id: "a1" }));
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	const field = ui.getByLabelText("Ask Davar");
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
	expect((ui.getByLabelText("Ask Davar") as HTMLTextAreaElement).value).toBe(
		"What is Abba?",
	);
	expect(ui.queryByText("Davar is writing…")).toBeNull();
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
		expect(ui.getByRole("button", { name: "Return to AI chat" })).toBeTruthy(),
	);
	expect(ui.queryByLabelText("Ask Davar")).toBeNull();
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
	fireEvent.click(
		await waitFor(() => ui.getByRole("button", { name: "Connect your AI" })),
	);
	expect(ui.getByLabelText("AI provider").closest("[tabindex]")).toBe(
		document.activeElement,
	);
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

test("an answer can be copied and asked again", async () => {
	const copied: string[] = [];
	const clipboard = spyOn(navigator.clipboard, "writeText").mockImplementation(
		async (text: string) => {
			copied.push(text);
		},
	);
	serveChat(async () => ({ id: "a1" }), threadWith("Abba means father."));
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	fireEvent.click(
		await waitFor(() => ui.getByRole("button", { name: "Copy answer" })),
	);
	await waitFor(() =>
		expect(ui.getByRole("button", { name: "Copied" })).toBeTruthy(),
	);
	expect(copied).toEqual(["Abba means father."]);
	clipboard.mockRestore();
	fireEvent.click(ui.getByRole("button", { name: "Retry" }));
	await waitFor(() =>
		expect(questionsSent()).toEqual(["What is Abba?", "What is Abba?"]),
	);
});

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
	fireEvent.click(ui.getByRole("button", { name: "מה פירוש בראשית 1:1?" }));
	expect((ui.getByLabelText("שאלו את דבר") as HTMLTextAreaElement).value).toBe(
		"מה פירוש בראשית 1:1?",
	);
	expect(ui.getByRole("button", { name: "שליחה" })).toBeTruthy();
});

test("the thread follows new content until the reader scrolls up, then offers a jump to the latest", async () => {
	serveChat(async () => ({ id: "a1" }), threadWith("Abba means father."));
	await capabilitiesStore.refresh();
	const ui = render(<ChatHost />);
	ask(ui, "What is Abba?");
	const thread = (await waitFor(() =>
		ui.getByRole("article", { name: "Davar" }).closest("[aria-busy]"),
	)) as HTMLElement;
	Object.defineProperty(thread, "scrollHeight", { configurable: true, value: 1000 });
	Object.defineProperty(thread, "clientHeight", { configurable: true, value: 400 });
	fireEvent.change(ui.getByLabelText("Ask Davar"), { target: { value: "F" } });
	expect(thread.scrollTop).toBe(1000);
	expect(ui.queryByRole("button", { name: "Jump to latest" })).toBeNull();

	thread.scrollTop = 100;
	fireEvent.scroll(thread);
	fireEvent.change(ui.getByLabelText("Ask Davar"), { target: { value: "Fo" } });
	expect(thread.scrollTop).toBe(100);
	fireEvent.click(ui.getByRole("button", { name: "Jump to latest" }));
	expect(thread.scrollTop).toBe(1000);
	expect(ui.queryByRole("button", { name: "Jump to latest" })).toBeNull();
});
