import { afterEach, expect, mock, test } from "bun:test";
import { join } from "node:path";
import { greekChapterPath } from "@davar/shared/greekBesorah";
import {
	interlinearBookPath,
	interlinearGlossesPath,
} from "@davar/shared/staticDataPaths";
import { resolveGloss } from "../services/interlinear";
import { resetStaticDataFetchCaches } from "../services/staticDataFetch";
import type { VerseResponse } from "../services/verseService";
import { installTestDom } from "../testDom";
import { VerseDisplay } from "./VerseDisplay";

installTestDom("http://localhost:5300/genesis/1/1");
const { act, cleanup, fireEvent, render } = await import(
	"@testing-library/react"
);
const originalFetch = globalThis.fetch;
afterEach(() => {
	cleanup();
	globalThis.fetch = originalFetch;
	resetStaticDataFetchCaches();
});

test("glosses handle prefixes, padded Strong's numbers and missing translations", () => {
	const entries = {
		H7225: { en: "beginning", fr: "commencement" },
		H430: { en: "God", es: " " },
		G0746: { es: "principio" },
		G20447: { en: "stoppage" },
	};
	expect(resolveGloss(entries, "Hb/H7225", "fr")).toBe("commencement");
	expect(resolveGloss(entries, "Hb/H7225", "he")).toBe("beginning");
	expect(resolveGloss(entries, " h0430 ", "es")).toBe("God");
	expect(resolveGloss(entries, "g746", "es")).toBe("principio");
	expect(resolveGloss(entries, "G20447", "fr")).toBe("stoppage");
	expect(resolveGloss(entries, "Hb", "en")).toBeUndefined();
});

const asset = (path: string) =>
	Bun.file(join(import.meta.dir, "../../../public/data", path)).json();

for (const book of ["genesis", "john"] as const) {
	for (const contextual of [false, true]) {
		test(`${book} 1:1 (${contextual ? "contextual" : "fallback"}) pairs every word with a clickable localized gloss in verse and chapter mode`, async () => {
			const greek = book === "john";
			const source: VerseResponse = greek
				? (await asset(greekChapterPath(book, 1))).verses[0]
				: (await asset("oe/genesis/1.json"))[0];
			const glosses = await asset(interlinearGlossesPath());
			const path = interlinearBookPath(book);
			const context = await asset(path);
			let bookLoads = 0;
			let loads = 0;
			globalThis.fetch = Object.assign(
				async (input: RequestInfo | URL) => {
					if (String(input).includes(interlinearGlossesPath())) {
						loads++;
						return Response.json(glosses);
					}
					if (String(input).includes(path)) {
						bookLoads++;
						if (contextual) return Response.json(context);
					}
					return Response.json({});
				},
				{ preconnect: originalFetch.preconnect },
			);
			const onWordClick = mock();
			const words = source.words.map((word, position) => ({
				...word,
				position,
			}));
			const sourceLanguage: "greek" | "hebrew" = greek ? "greek" : "hebrew";
			const props = {
				book,
				bookName: book,
				bookNameHebrew: "",
				chapter: 1,
				verseNumber: 1,
				verseRef: `${book} 1:1`,
				hebrewText: source.text ?? source.hebrew,
				translation: "",
				words,
				sourceLanguage,
				onWordClick,
				chapterVerses: [{ ...source, words, source_language: sourceLanguage }],
			};
			const view = render(<VerseDisplay {...props} language="en" />);
			const originals = Array.from(
				view.container.querySelectorAll("button"),
				(button) => button.textContent,
			);
			view.rerender(
				<VerseDisplay {...props} language="en" interlinear translationOnly />,
			);
			await act(async () => {});
			expect(view.container.querySelector("button")).toBeNull();
			expect(loads).toBe(0);
			expect(bookLoads).toBe(0);
			for (const showFullChapter of [false, true]) {
				for (const language of ["en", "es", "fr"] as const) {
					view.rerender(
						<VerseDisplay
							{...props}
							language={language}
							interlinear
							showOnboardingHint
							showFullChapter={showFullChapter}
						/>,
					);
					await view.findAllByText(
						contextual
							? (greek
									? { en: "was", fr: "était", es: "era" }
									: {
											en: "In the beginning",
											fr: "Au commencement",
											es: "En el principio",
										})[language]
							: greek
								? glosses.G1722[language]
								: glosses.H7225[language],
					);
					const buttons = view.container.querySelectorAll("button");
					expect(buttons.length).toBe(words.length);
					for (const [index, word] of words.entries()) {
						const gloss = buttons[index].querySelector('[dir="ltr"]');
						expect(gloss?.textContent).toBe(
							contextual
								? context["1:1"][index][["en", "fr", "es"].indexOf(language)]
								: glosses[word.strong?.split("/").at(-1) ?? ""][language],
						);
						if (!gloss) throw new Error("Missing gloss");
						expect(gloss.previousElementSibling?.textContent).toBe(
							originals[index],
						);
						fireEvent.click(gloss);
						expect(onWordClick).toHaveBeenLastCalledWith(word, {
							chapter: 1,
							verse: 1,
						});
					}
				}
			}
			view.rerender(<VerseDisplay {...props} language="en" />);
			expect(view.container.querySelector("button")?.textContent).toBe(
				originals[0],
			);
			expect(loads).toBe(1);
			expect(bookLoads).toBe(1);
		});
	}
}

test("a contextual gloss overrides only the available language at this position", () => {
	const entries = { G1510: { en: "to be", fr: "être", es: "ser" } };
	expect(resolveGloss(entries, "G1510", "fr", ["was", "était"])).toBe("était");
	expect(resolveGloss(entries, "G1510", "es", ["was", "était"])).toBe("ser");
	expect(resolveGloss(entries, "G1510", "he", ["was"])).toBe("was");
	expect(resolveGloss(entries, "G1510", "en", null)).toBe("to be");
});

test("Hebrew Besorah stays plain and clickable with interlinear on", async () => {
	const source: VerseResponse = (await asset("hutter/john/1.json"))[0];
	const words = source.words.map((word, position) => ({ ...word, position }));
	const glosses = await asset(interlinearGlossesPath());
	globalThis.fetch = Object.assign(async () => Response.json(glosses), {
		preconnect: originalFetch.preconnect,
	});
	const onWordClick = mock();
	const props = {
		book: "john",
		bookName: "John",
		bookNameHebrew: "",
		chapter: 1,
		verseNumber: 1,
		verseRef: "John 1:1",
		hebrewText: source.hebrew,
		translation: "",
		words,
		isBesorah: true,
		onWordClick,
		chapterVerses: [{ ...source, words }],
	};
	const view = render(<VerseDisplay {...props} language="en" />);
	for (const showFullChapter of [false, true]) {
		const display = (interlinear: boolean) => (
			<VerseDisplay
				{...props}
				language="en"
				interlinear={interlinear}
				showFullChapter={showFullChapter}
			/>
		);
		view.rerender(display(false));
		const text = view.container.textContent;
		view.rerender(display(true));
		await act(async () => {});
		expect(view.container.textContent).toBe(text);
		fireEvent.click(view.getByText(words[0].text));
		expect(onWordClick).toHaveBeenLastCalledWith(words[0], {
			chapter: 1,
			verse: 1,
		});
	}
});
