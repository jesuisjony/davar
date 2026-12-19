import { telegram } from "@davar/shared/telegram";
import { afterEach, expect, type Mock, spyOn, test } from "bun:test";
import type { Article } from "@davar/shared/productContracts";
import { translate } from "../hooks/useTranslation";
import { productApi, mcpServerUrl } from "../services/productApi";
import { installTestDom } from "../testDom";
import { CommentarySourcesScreen } from "./CommentarySourcesScreen";
import { ConnectScreen } from "./ConnectScreen";
import { DonationPage } from "./DonationPage";
import { FeedbackScreen } from "./FeedbackScreen";
import { SupportScreen } from "./SupportScreen";
import { SourcesScreen } from "./SourcesScreen";

installTestDom("http://localhost:5300/donate");
const { cleanup, render } = await import("@testing-library/react");

const originalClipboard = Object.getOwnPropertyDescriptor(
	navigator,
	"clipboard",
);
const originalExecCommand = document.execCommand;
const originalPublicApiUrl = process.env.PUBLIC_API_URL;
let request: Mock<typeof productApi.request> | null = null;

afterEach(() => {
	telegram.enabled = false;
	cleanup();
	request?.mockRestore();
	request = null;
	if (originalClipboard) {
		Object.defineProperty(navigator, "clipboard", originalClipboard);
	}
	document.execCommand = originalExecCommand;
	if (originalPublicApiUrl === undefined) {
		delete process.env.PUBLIC_API_URL;
	} else {
		process.env.PUBLIC_API_URL = originalPublicApiUrl;
	}
});

const article: Article = {
	id: "note",
	source_id: "shaul",
	title: "A note",
	locale: "en",
	source_url: "https://shaul.vercel.app/a",
	attribution: "Shaul",
	references: [],
	revision: "1",
};

function renderResource(Page: typeof SupportScreen | typeof FeedbackScreen | typeof DonationPage) {
	return render(<Page language="en" onBack={() => {}} />);
}

test("support, feedback and donations have no Telegram links during email-only launch", () => {
	for (const Page of [SupportScreen, FeedbackScreen, DonationPage]) {
		const ui = renderResource(Page);
		const links = Array.from(ui.container.querySelectorAll("a"), (link) => link.href);
		expect(links.some((href) => href.includes("t.me/"))).toBe(false);
		if (Page !== DonationPage) expect(links).toContain("mailto:hi@davar.bible");
		expect(ui.queryByText(/Telegram/i)).toBeNull();
		ui.unmount();
	}
});

test("donate is a flat list of giving links", () => {
	telegram.enabled = true;
	const ui = renderResource(DonationPage);
	expect(ui.getByRole("heading", { name: "Donate" })).toBeTruthy();
	expect(
		ui.getByText(
			"Davar is free to read, without ads. If it serves your study, you can help keep it going.",
		),
	).toBeTruthy();
	expect(ui.getByRole("link", { name: /Ko-fi/ }).getAttribute("href")).toBe(
		"https://ko-fi.com/jesuisjony",
	);
	expect(
		ui.getByRole("link", { name: /GitHub Sponsors/ }).getAttribute("href"),
	).toBe("https://github.com/sponsors/jesuisjony");
	expect(
		ui.getByRole("link", { name: /@jesuisjony/ }).getAttribute("href"),
	).toBe("https://t.me/jesuisjony");
	expect(
		ui
			.getByRole("link", { name: "Get it on Google Play" })
			.getAttribute("href"),
	).toBe("https://play.google.com/store/apps/details?id=bible.davar");
	expect(ui.container.querySelector("#kofi-inline-container")).toBeNull();
});

test("resource copy is translated in Spanish and Hebrew", () => {
	for (const language of ["es", "he"] as const) {
		for (const key of [
			"donate.intro",
			"donate.give",
			"support.copyAddress",
			"support.telegramLead",
			"commentarySources.open",
			"commentarySources.read",
		]) {
			expect(translate(language, key)).not.toBe(key);
		}
		for (const key of [
			"connect.title",
			"connect.intro",
			"connect.copy",
			"connect.copied",
			"connect.manual",
			"connect.claude",
			"connect.grok",
			"connect.save",
			"connect.try",
			"connect.question",
			"connect.notice",
		]) {
			expect(translate(language, key)).not.toBe(key);
			expect(translate(language, key)).not.toBe(translate("en", key));
		}
	}
});

test("support focuses the email and keeps telegram quiet", async () => {
	telegram.enabled = true;
	const ui = renderResource(SupportScreen);
	expect(ui.getByRole("heading", { name: "Support" })).toBeTruthy();
	expect(ui.getByText("hi@davar.bible")).toBeTruthy();
	expect(
		ui.getByRole("link", { name: "Email support" }).getAttribute("href"),
	).toBe("mailto:hi@davar.bible");
	const copy = ui.getByRole("button", { name: "Copy address" });
	Object.defineProperty(navigator, "clipboard", {
		configurable: true,
		value: { writeText: async () => {} },
	});
	document.execCommand = () => false;
	copy.click();
	expect(await ui.findByRole("button", { name: "Copied" })).toBeTruthy();
	cleanup();
	const fallback = renderResource(SupportScreen);
	Object.defineProperty(navigator, "clipboard", {
		configurable: true,
		value: {
			writeText: async () => {
				throw new Error("denied");
			},
		},
	});
	document.execCommand = () => true;
	fallback.getByRole("button", { name: "Copy address" }).click();
	expect(await fallback.findByRole("button", { name: "Copied" })).toBeTruthy();
	expect(
		ui.getByText("Prefer chat? Message the developer on Telegram"),
	).toBeTruthy();
	expect(
		ui.getByRole("link", { name: "@jesuisjony" }).getAttribute("href"),
	).toBe("https://t.me/jesuisjony");
});

test("commentary lists the source and a published article", async () => {
	request = spyOn(productApi, "request").mockResolvedValue({
		articles: [article],
	});
	const ui = render(
		<CommentarySourcesScreen language="en" onBack={() => {}} />,
	);
	expect(ui.getByRole("heading", { name: "Commentary Sources" })).toBeTruthy();
	expect(ui.getByRole("link", { name: /Shaul/ }).getAttribute("href")).toBe(
		"https://shaul.vercel.app/",
	);
	const note = await ui.findByRole("link", { name: /A note/ });
	expect(note.getAttribute("href")).toBe("https://shaul.vercel.app/a");
	expect(note.textContent).toContain("Read");
});

test("commentary offers retry when the catalog fails", async () => {
	request = spyOn(productApi, "request").mockRejectedValue(new Error("down"));
	const ui = render(
		<CommentarySourcesScreen language="en" onBack={() => {}} />,
	);
	expect(await ui.findByRole("button", { name: "Retry" })).toBeTruthy();
	expect(
		ui.getByText(
			"The article catalog is unavailable. You can still visit the source above.",
		),
	).toBeTruthy();
});

test("mcpServerUrl uses PUBLIC_API_URL and strips trailing slashes", () => {
	delete process.env.PUBLIC_API_URL;
	expect(mcpServerUrl()).toBe("http://127.0.0.1:3000/mcp");
	process.env.PUBLIC_API_URL = "https://api.davar.bible";
	expect(mcpServerUrl()).toBe("https://api.davar.bible/mcp");
	process.env.PUBLIC_API_URL = "https://api.davar.bible///";
	expect(mcpServerUrl()).toBe("https://api.davar.bible/mcp");
});

test("connect renders setup instructions and copies the MCP URL", async () => {
	delete process.env.PUBLIC_API_URL;
	let copiedUrl = "";
	Object.defineProperty(navigator, "clipboard", {
		configurable: true,
		value: {
			writeText: async (text: string) => {
				copiedUrl = text;
			},
		},
	});
	document.execCommand = () => false;

	let backed = 0;
	const ui = render(
		<ConnectScreen
			language="en"
			onBack={() => {
				backed += 1;
			}}
		/>,
	);
	expect(ui.getByRole("heading", { name: "Connect Davar" })).toBeTruthy();
	expect(ui.getByRole("heading", { name: "Try asking" })).toBeTruthy();
	const urlNode = ui.getByText("http://127.0.0.1:3000/mcp");
	expect(urlNode.textContent?.endsWith("/mcp")).toBe(true);
	expect(urlNode.getAttribute("dir")).toBe("ltr");
	for (const text of [
		"Look up Scripture, study notes and biblical dates in your chat. No Davar account is needed.",
		"Select and copy the URL above.",
		"Claude",
		"Open Settings → Connectors → Add custom connector.",
		"Grok",
		"Open Connectors → New Connector → Custom.",
		"Name the connector Davar, paste the server URL and save. Enable Davar in your chat.",
		"What do Davar’s sources say about Shabat? Show me the citations.",
		"Your chat sends search terms to Davar. Davar provides sources. Check the answer against them.",
	]) {
		expect(ui.getByText(text)).toBeTruthy();
	}

	ui.getByRole("button", { name: "Copy URL" }).click();
	expect(await ui.findByRole("button", { name: "Copied" })).toBeTruthy();
	expect(copiedUrl).toBe("http://127.0.0.1:3000/mcp");
	ui.getByRole("button", { name: "Settings" }).click();
	expect(backed).toBe(1);
});

test("connect keeps the MCP URL left-to-right in Hebrew", () => {
	delete process.env.PUBLIC_API_URL;
	const ui = render(<ConnectScreen language="he" onBack={() => {}} />);
	expect(ui.container.querySelector("main")?.getAttribute("dir")).toBe("rtl");
	expect(ui.getByText("http://127.0.0.1:3000/mcp").getAttribute("dir")).toBe(
		"ltr",
	);
	expect(
		ui.getByRole("heading", { name: translate("he", "connect.title") }),
	).toBeTruthy();
});

for (const language of ["fr", "en", "es", "he"] as const) {
	test(`Text Sources links the French edition in ${language}`, () => {
		const ui = render(<SourcesScreen language={language} onBack={() => {}} />);
		expect(
			ui.getByText(translate(language, "home.sources.frenchTranslationLabel")),
		).toBeTruthy();
		const link = ui.getByRole("link", {
			name: "Bible de Yéhoshoua ha Mashiah, ANJC Production",
		});
		expect(link.getAttribute("href")).toBe("https://bym.bible");
	});
}
