import { VerseDisplay } from "./VerseDisplay";
import { translate } from "../hooks/useTranslation";
import { expect, spyOn, test } from "bun:test";
import { CLOSED_CAPABILITIES, createCapabilitiesStore } from "@davar/shared/productCapabilities";
import { renderToStaticMarkup } from "react-dom/server";
import { capabilitiesStore } from "../hooks/useProductCapabilities";
import { productApi } from "../services/productApi";
import { NavigationBar } from "./NavigationBar";
import { SettingsScreen } from "./SettingsScreen";

const props = {
	activeDestination: "verse",
	onDestinationClick: () => {},
	settingsOpen: false,
	onSettingsOpenChange: () => {},
	onSelectionMenuOpenChange: () => {},
	book: "Genesis",
	bookDisplayName: "Genesis",
	bookHebrew: "בראשית",
	chapter: 1,
	verse: 1,
	books: [{ name: "Genesis", hebrew: "בראשית", spanish: "Génesis" }],
	chapterCount: 50,
	verseCount: 31,
	onBookChange: () => {},
	onChapterChange: () => {},
	onVerseChange: () => {},
	theme: "light",
	onThemeChange: () => {},
	language: "en",
	onLanguageChange: () => {},
	besorahLanguage: "hebrew",
	onBesorahLanguageChange: () => {},
	interlinear: false,
	onInterlinearChange: () => {},
	greekAvailable: false,
	besorahTextVersion: "delitzsch",
	onBesorahTextVersionChange: () => {},
	showQumran: false,
	onQumranChange: () => {},
	showFullChapter: false,
	onFullChapterChange: () => {},
	seferMode: false,
	onSeferModeChange: () => {},
	hebrewOnly: false,
	onHebrewOnlyChange: () => {},
	showNikud: false,
	onNikudChange: () => {},
	showCantillation: false,
	onCantillationChange: () => {},
	translationOnly: false,
	onTranslationOnlyChange: () => {},
} as const;

test("both settings surfaces show the saved interlinear switch after Gospel language", () => {
	const settings = { ...props, greekAvailable: true, interlinear: true };
	for (const html of [
		renderToStaticMarkup(<NavigationBar {...settings} settingsOpen />),
		renderToStaticMarkup(<SettingsScreen {...settings} />),
	]) {
		expect(html).toMatch(
			/aria-label="Gospel language".*aria-label="Interlinear" aria-checked="true".*aria-label="Gospel text"/,
		);
	}
});

test("book trigger is wired to the book selector panel", () => {
	const html = renderToStaticMarkup(<NavigationBar {...props} />);
	expect(html).toContain('aria-controls="navigation-book-selector"');
	expect(html).not.toContain("Search book");
});

test("scripture tab uses the translated label", () => {
	const english = renderToStaticMarkup(<NavigationBar {...props} />);
	const spanish = renderToStaticMarkup(
		<NavigationBar {...props} language="es" />,
	);
	expect(english).toContain("Scripture");
	expect(spanish).toContain("Escrituras");
});

test("commentary appears on first render until capabilities disable it", async () => {
	const store = createCapabilitiesStore(productApi);
	const snapshot = spyOn(capabilitiesStore, "getSnapshot").mockImplementation(
		store.getSnapshot,
	);
	const request = spyOn(productApi, "request").mockResolvedValue(CLOSED_CAPABILITIES);
	try {
		const pending = store.refresh();
		const initial = renderToStaticMarkup(<NavigationBar {...props} />);
		await pending;
		const resolved = renderToStaticMarkup(<NavigationBar {...props} />);
		for (const label of ["Scripture", "Commentary", "Calendar", "Settings"]) {
			expect(initial).toContain(label);
		}
		expect(initial).not.toContain("Assemblies");
		expect(resolved).not.toContain("Commentary");
	} finally {
		request.mockRestore();
		snapshot.mockRestore();
	}
});

test("assemblies tab uses the translated label", async () => {
	const request = spyOn(productApi, "request").mockImplementation(
		async () =>
			({
				...CLOSED_CAPABILITIES,
				flags: { ...CLOSED_CAPABILITIES.flags, assemblies: true },
			}) as never,
	);
	await capabilitiesStore.refresh();
	const hebrew = renderToStaticMarkup(
		<NavigationBar {...props} language="he" />,
	);
	const spanish = renderToStaticMarkup(
		<NavigationBar {...props} language="es" />,
	);
	request.mockRestore();
	await capabilitiesStore.refresh();
	expect(hebrew).toContain(">קהילות</button>");
	expect(hebrew).not.toContain("Assemblies");
	expect(spanish).toContain(">Asambleas</button>");
});

test("commentary tab uses the translated label", async () => {
	const request = spyOn(productApi, "request").mockImplementation(
		async () =>
			({
				...CLOSED_CAPABILITIES,
				flags: { ...CLOSED_CAPABILITIES.flags, commentary: true },
			}) as never,
	);
	await capabilitiesStore.refresh();
	const hebrew = renderToStaticMarkup(
		<NavigationBar {...props} language="he" />,
	);
	const spanish = renderToStaticMarkup(
		<NavigationBar {...props} language="es" />,
	);
	request.mockRestore();
	await capabilitiesStore.refresh();
	expect(hebrew).toContain(">פרשנות</button>");
	expect(hebrew).not.toContain("Commentary");
	expect(spanish).toContain(">Comentario</button>");
});

test("the settings dropdown shows the release version only when open", async () => {
	const version = (
		await Bun.file(new URL("../../../../version.txt", import.meta.url)).text()
	).trim();
	expect(version).toMatch(/^\d+\.\d+\.\d+$/);
	const open = renderToStaticMarkup(<NavigationBar {...props} settingsOpen />);
	const closed = renderToStaticMarkup(<NavigationBar {...props} />);
	expect(open).toContain(`>${version}<`);
	expect(closed).not.toContain(`>${version}<`);
});

test("French location panels use the available height without a source banner", async () => {
	const { installTestDom } = await import("../testDom");
	installTestDom("http://localhost/verse");
	const { render, fireEvent, cleanup } = await import(
		"@testing-library/react/pure"
	);
	const css = await Bun.file(
		new URL("../../styles/index.css", import.meta.url),
	).text();
	expect(css).toMatch(
		/\.scripture-picker\s*\{\s*height: calc\(100dvh - 100% - /,
	);
	const { container } = render(<NavigationBar {...props} language="fr" />);
	try {
		for (const kind of ["book", "chapter", "verse"]) {
			const id = `navigation-${kind}-selector`;
			const trigger = container.querySelector(`[aria-controls="${id}"]`);
			if (!trigger) throw new Error(`Missing ${kind} trigger`);
			fireEvent.click(trigger);
			const panel = container.querySelector(`#${id}`);
			expect(panel?.parentElement).toBe(
				container.querySelector(".app-navigation"),
			);
			expect(panel?.classList.contains("scripture-picker")).toBe(true);
			expect(panel?.className).not.toMatch(/aspect-square|max-h-/);
			expect(panel?.textContent).not.toContain("ANJC Production");
			expect(panel?.querySelector("a")).toBeNull();
			if (kind === "book") expect(panel?.textContent).toContain("Genèse");
		}
	} finally {
		cleanup();
	}
});

test("the navbar and verse action share cached flags on their first render", () => {
	for (const commentary of [true, false]) {
		const store = createCapabilitiesStore(productApi, {
			read: () => JSON.stringify({
				flags: { commentary, ai_shared_openrouter: true, assemblies: false },
				ai: { available: true },
			}),
			write: () => {},
		});
		const snapshot = spyOn(capabilitiesStore, "getSnapshot").mockImplementation(
			store.getSnapshot,
		);
		try {
			const html = renderToStaticMarkup(
				<>
					<NavigationBar {...props} />
					<VerseDisplay
						{...props}
						hebrewText=""
						translation="Sample translation"
						verseRef="Genesis 1:1"
						verseNumber={1}
						bookName={props.book}
						bookNameHebrew={props.bookHebrew}
						words={[]}
						onWordClick={() => {}}
						onCommentary={() => {}}
					/>
				</>,
			);
			expect(html.includes("Commentary")).toBe(commentary);
			expect(html.includes(translate("en", "commentaryChat.attachVerse"))).toBe(commentary);
			expect(html).toContain("Sample translation");
			expect(html).not.toContain("Assemblies");
		} finally {
			snapshot.mockRestore();
		}
	}
});
