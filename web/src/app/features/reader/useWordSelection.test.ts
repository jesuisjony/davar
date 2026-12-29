import { afterEach, expect, test } from "bun:test";
import { verseRef } from "@davar/shared/contextualRelationships";
import { createElement } from "react";
import type { WordResponse } from "../../services/staticData";
import { installTestDom } from "../../testDom";
import { useWordSelection } from "./useWordSelection";
import { WordCard } from "./WordCard";

const dom = installTestDom("http://localhost:5300/john/1/1");
Object.defineProperty(dom, "matchMedia", {
	configurable: true,
	value: () => ({
		matches: false,
		addEventListener: () => {},
		removeEventListener: () => {},
	}),
});
const { act, cleanup, render, renderHook } = await import(
	"@testing-library/react"
);
afterEach(cleanup);

const noop = () => {};
const baseProps = {
	books: [],
	currentChapter: 1,
	currentVerse: 1,
	currentScreen: "verse",
	currentVerseData: null,
	chapterVerses: [],
	language: "es" as const,
	besorahTextVersion: "delitzsch" as const,
	setCurrentBook: noop,
	setCurrentChapter: noop,
	setCurrentVerse: noop,
};

const word = { text: "fixture", position: 1 } as WordResponse;

test("a retained selection keeps the book it was clicked in", () => {
	const { result, rerender } = renderHook(
		({ currentBook }) => useWordSelection({ ...baseProps, currentBook }),
		{ initialProps: { currentBook: "Mark" } },
	);

	act(() => result.current.handleWordClick(word, { chapter: 1, verse: 1 }));
	expect(result.current.selectedWordContext).toEqual({
		book: "Mark",
		chapter: 1,
		verse: 1,
	});

	rerender({ currentBook: "John" });

	expect(result.current.selectedWordContext).toBeNull();
	const retained = result.current.lastSelectedWordContext;
	expect(retained?.book).toBe("Mark");
	expect(
		retained && verseRef(retained.book, retained.chapter, retained.verse),
	).toEqual({ book_id: "mark", chapter: 1, verse: 1 });
});

for (const [source_language, text, translit_he, translit_en, translit_es] of [
	["greek", "ἀρχῇ", "ארכיי", "archē", "arjé"],
	["hebrew", "ראשית", "ראשית", "reshit", "reshít"],
] as const) {
	test(`French selects Latin transliteration for a ${source_language} word and its analysis`, async () => {
		const { result } = renderHook(() =>
			useWordSelection({ ...baseProps, currentBook: "John", language: "fr" }),
		);
		const fields = {
			source_language,
			text,
			translit_he,
			translit_en,
			translit_es,
		};
		act(() => result.current.handleWordClick({ ...word, ...fields }));
		const selection = result.current;
		const view = render(
			createElement(WordCard, {
				word: text,
				sourceLanguage: source_language,
				language: "fr",
				transliteration: selection.getTransliterationForLanguage(
					selection.selectedWord,
				),
				meanings: [],
				instances: [],
				onInstanceClick: noop,
			}),
		);
		expect(await view.findByText(translit_en)).toBeTruthy();
		const analysis = {
			...fields,
			strong_number: source_language === "greek" ? "G0746" : "H7225",
			definitions: [],
			occurrences_count: 1,
		};
		expect(selection.getAnalysisTransliterationForLanguage(analysis)).toBe(
			translit_en,
		);
		expect(
			selection.getAnalysisTransliterationForLanguage({
				...analysis,
				translit_en: undefined,
			}),
		).toBe(translit_es);
	});
}
