import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TS2009_BOOK_FILE_MAP } from "../../shared/ts2009BookFileMap";
import {
	translationColumnWidth,
	translationLineWidths,
} from "./app/components/translationLines";
import { mountAfterFonts } from "./readerFonts";

const html = readFileSync(join(import.meta.dir, "..", "index.html"), "utf8");
const source = html.match(
	/<script id="davar-early-boot">([\s\S]*?)<\/script>/,
)?.[1];

if (!source) {
	throw new Error("index.html is missing the early verse boot script");
}

new Function(source)();

const readEarlyVerseTarget = (
	globalThis as typeof globalThis & {
		__davarReadEarlyVerseTarget: (
			pathname: string,
			stored: {
				book?: string;
				chapter?: number;
				verse?: number;
				translationOnly?: boolean;
				besorahTextVersion?: string;
			} | null,
		) => { path: string; verse: number } | null;
	}
).__davarReadEarlyVerseTarget;

test("a verse url points at that chapter file", () => {
	expect(readEarlyVerseTarget("/verse/Genesis/1/1", null)).toEqual({
		path: "/data/oe/genesis/1.json",
		verse: 1,
	});
});

test("the home route uses the stored position", () => {
	expect(
		readEarlyVerseTarget("/", {
			book: "Exodus",
			chapter: 2,
			verse: 3,
		}),
	).toEqual({
		path: "/data/oe/exodus/2.json",
		verse: 3,
	});
});

test("a besorah url uses the selected text", () => {
	expect(
		readEarlyVerseTarget("/verse/Matthew/5/3", {
			besorahTextVersion: "hutter",
		}),
	).toEqual({
		path: "/data/hutter/matthew/5.json",
		verse: 3,
	});
	expect(readEarlyVerseTarget("/verse/Matthew/5/3", null)).toEqual({
		path: "/data/besorah/matthew/5.json",
		verse: 3,
	});
});

test("translation-only reading and other screens stay quiet", () => {
	expect(readEarlyVerseTarget("/", { translationOnly: true })).toBeNull();
	expect(readEarlyVerseTarget("/commentary", null)).toBeNull();
});

const earlyApi = globalThis as typeof globalThis & {
	__davarEarlyDisplayWord: (
		text: string,
		stored: { showCantillation?: boolean; showNikud?: boolean } | null,
	) => string;
	__davarEarlyTranslationLines: (
		wordCount: number,
		columnWidth: number,
	) => number[];
	__davarEarlyTranslationStem: (bookId: string) => string;
	__davarEarlyTranslationText: (
		payload: unknown,
		chapter: number,
		verse: number,
	) => string;
};

test("early words sit in a block so the spaces between them remain", () => {
	const rule = html.match(/\.early-verse\s*\{[^}]*\}/)?.[0] ?? "";
	expect(rule).toContain("display: block");
	expect(rule).toContain("word-spacing: 0.24em");
});

test("early words match the settled verse, without cantillation or slash marks", () => {
	expect(
		earlyApi.__davarEarlyDisplayWord("בְּ/רֵאשִׁ֖ית", {
			showCantillation: false,
		}),
	).toBe("בְּרֵאשִׁית");
});

test("the early translation stem matches the published book file", () => {
	for (const [bookId, stem] of Object.entries(TS2009_BOOK_FILE_MAP)) {
		expect(earlyApi.__davarEarlyTranslationStem(bookId)).toBe(stem);
	}
	expect(earlyApi.__davarEarlyTranslationStem("not-a-book")).toBe("not-a-book");
});

test("the early translation line reads the requested verse", () => {
	expect(
		earlyApi.__davarEarlyTranslationText(
			{
				chapters: [
					{
						number: 1,
						verses: [{ number: 1, text: "In the beginning" }],
					},
				],
			},
			1,
			1,
		),
	).toBe("In the beginning");
	expect(earlyApi.__davarEarlyTranslationText({ chapters: [] }, 1, 1)).toBe("");
});

test("the translation skeleton is one bar per line", () => {
	const wide = earlyApi.__davarEarlyTranslationLines(7, 864);
	expect(wide).toHaveLength(1);
	expect(wide[0]).toBeGreaterThan(200);
	expect(wide[0]).toBeLessThan(864);
	const narrow = earlyApi.__davarEarlyTranslationLines(7, 310);
	expect(narrow.length).toBeGreaterThan(1);
	expect(narrow[0]).toBe(310);
	expect(narrow[narrow.length - 1]).toBeGreaterThan(0);
	expect(narrow[narrow.length - 1]).toBeLessThan(310);
});

test("react translation bars use the early line rule", () => {
	expect(translationColumnWidth(390)).toBe(310);
	expect(translationColumnWidth(1280)).toBe(864);
	for (const [wordCount, columnWidth] of [
		[7, 864],
		[7, 310],
		[400, 320],
		[0, 864],
	] as const) {
		expect(translationLineWidths(wordCount, columnWidth)).toEqual(
			earlyApi.__davarEarlyTranslationLines(wordCount, columnWidth),
		);
	}
});

type FakeFontDoc = {
	fonts: { load: (font: string, text: string) => Promise<unknown> };
	getElementById: (id: string) => {
		media: string;
		addEventListener: (type: string, listener: () => void) => void;
	} | null;
};

const loadEarlyFonts = (
	globalThis as typeof globalThis & {
		__davarLoadEarlyFonts: (doc: FakeFontDoc, waitMs: number) => Promise<void>;
	}
).__davarLoadEarlyFonts;

const hebrew = /[֐-׿]/;

test("the opening verse waits for the hebrew faces of the reader and navbar fonts", async () => {
	const loads: [string, string][] = [];
	let finishSheet = () => {};
	let settled = false;
	const ready = loadEarlyFonts(
		{
			fonts: {
				load: (font, text) => {
					loads.push([font, text]);
					return Promise.resolve([]);
				},
			},
			getElementById: (id) =>
				id === "davar-fonts"
					? {
							media: "print",
							addEventListener: (type, listener) => {
								if (type === "load") finishSheet = listener;
							},
						}
					: null,
		},
		10_000,
	).then(() => {
		settled = true;
	});
	await Bun.sleep(5);
	expect(loads).toEqual([]);
	expect(settled).toBe(false);
	finishSheet();
	await ready;
	const cardo = loads.find(([font]) => /\bCardo\b/.test(font));
	const suez = loads.find(([font]) => /Suez One/.test(font));
	expect(cardo?.[0]).toContain("48px");
	expect(cardo?.[1]).toMatch(hebrew);
	expect(cardo?.[1]).toContain(" ");
	expect(suez?.[1]).toMatch(hebrew);
	expect(suez?.[1]).toContain(" ");
	expect(loads.some(([font]) => /\bInter\b/.test(font))).toBe(true);
});

test("a stalled font request does not hold the opening verse forever", async () => {
	const started = performance.now();
	await loadEarlyFonts(
		{
			fonts: { load: () => new Promise(() => {}) },
			getElementById: () => ({ media: "all", addEventListener: () => {} }),
		},
		30,
	);
	expect(performance.now() - started).toBeLessThan(1000);
});

test("index.html connects to the font hosts before the stylesheet", () => {
	const head = html.slice(0, html.indexOf("</head>"));
	const sheet = head.indexOf('id="davar-fonts"');
	expect(sheet).toBeGreaterThan(-1);
	expect(
		head.indexOf('rel="preconnect" href="https://fonts.gstatic.com"'),
	).toBeLessThan(sheet);
	expect(
		head.indexOf('rel="preconnect" href="https://fonts.googleapis.com"'),
	).toBeLessThan(sheet);
	expect(head).toMatch(/family=Cardo[^"]*family=Inter[^"]*Suez\+One/);
});

test("the opening verse leaves room for the desktop scroll hint only while the reader still shows it", () => {
	const showsHint = (
		globalThis as typeof globalThis & {
			__davarEarlyShowsScrollHint: (
				stored: { desktopScrollHintCount?: number } | null,
			) => boolean;
		}
	).__davarEarlyShowsScrollHint;
	expect(showsHint(null)).toBe(true);
	expect(showsHint({ desktopScrollHintCount: 4 })).toBe(true);
	expect(showsHint({ desktopScrollHintCount: 5 })).toBe(false);
});

test("the reader shares the overlay font barrier on a cold start", async () => {
	const main = readFileSync(join(import.meta.dir, "main.tsx"), "utf8");
	const mounted: string[] = [];
	expect(main).toContain("mountAfterFonts(ready");
	expect(main).toContain(".__davarReaderFonts");
	expect(source).toContain("globalThis.__davarReaderFonts = fontsReady");
	const { promise, resolve } = Promise.withResolvers<void>();
	mountAfterFonts(promise, () => mounted.push("reader"));
	expect(mounted).toEqual([]);
	resolve();
	await promise;
	expect(mounted).toEqual(["reader"]);
	mountAfterFonts(undefined, () => mounted.push("other route"));
	expect(mounted).toEqual(["reader", "other route"]);
});

test("critical fonts resolve locally even without the external stylesheet", () => {
	const rules =
		html.match(/<style id="davar-fonts">([\s\S]*?)<\/style>/)?.[1] ?? "";
	for (const face of ["cardo-hebrew", "suez-one-hebrew", "inter-latin"]) {
		expect(rules).toContain(`/fonts/reader/${face}-`);
	}
	for (const [, path] of rules.matchAll(/url\("(\/fonts\/reader\/[^"]+)"\)/g)) {
		const bytes = readFileSync(join(import.meta.dir, "../public", path));
		expect(bytes.subarray(0, 4).toString()).toBe("wOF2");
	}
});
