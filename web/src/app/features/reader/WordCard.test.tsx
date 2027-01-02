import { buildWordEntry } from "@davar/shared/wordEntry";
import { interlinearFixtures } from "@davar/shared/interlinearFixtures";
import { normalWordFixtures } from "@davar/shared/normalWordFixtures";
import { afterEach, expect, mock, test } from "bun:test";
import {
	loadGreekLexiconEntry,
	loadLexiconEntry,
	resetStaticDataCachesForTests,
} from "../../services/staticData";
import { installTestDom } from "../../testDom";
import { WordCard } from "./WordCard";

installTestDom("http://localhost:5300/genesis/1/1");
const { act, cleanup, fireEvent, render } = await import(
	"@testing-library/react"
);
afterEach(cleanup);

async function withStaticData(
	respond: (path: string) => Promise<Response>,
	run: () => Promise<void>,
) {
	const originalFetch = globalThis.fetch;
	resetStaticDataCachesForTests();
	globalThis.fetch = Object.assign(
		(input: RequestInfo | URL) =>
			respond(new URL(String(input), "https://davar.test").pathname),
		{ preconnect: originalFetch.preconnect },
	);
	try {
		await run();
	} finally {
		globalThis.fetch = originalFetch;
		resetStaticDataCachesForTests();
	}
}

for (const [language, tab, counts, label] of [
	["en", "Instances", "Total 81 · Tanaj 51 · Besorah 30", "Gen 1:1"],
	["es", "Instancias", "Total 81 · Tanaj 51 · Besorah 30", "Gén 1:1"],
	["he", "מופעים", "סה״כ 81 · תנ״ך 51 · בשורה 30", "בראשית 1:1"],
] as const) {
	test(`word card shows token totals and opens the original reference in ${language}`, () => {
		const open = mock();
		const view = render(
			<WordCard
				word="ראשית"
				strongNumber="H7225"
				language={language}
				meanings={[]}
				instances={[{ verse: "gen 1:1", text: "" }]}
				onInstanceClick={open}
			/>,
		);
		fireEvent.click(view.getByText(tab));
		expect(view.getByText(counts)).toBeTruthy();
		fireEvent.click(view.getByRole("button", { name: label }));
		expect(open).toHaveBeenCalledWith("gen 1:1");
	});
}

for (const [sourceLanguage, strong, expected] of [
	["hebrew", "H7225", "Commencement"],
	["greek", "G3056", "Mot"],
	["greek", "G1510", "Être"],
] as const) {
	test(`French WordCard shows the published meaning and derivation for ${strong}`, async () => {
		await withStaticData(
			async (path) => {
				const file = Bun.file(
					new URL(`../../../../public${path}`, import.meta.url),
				);
				return new Response(await file.text(), {
					headers: { "content-type": "application/json" },
				});
			},
			async () => {
				const load =
					sourceLanguage === "greek" ? loadGreekLexiconEntry : loadLexiconEntry;
				const entry = await load(strong, "fr");
				if (!entry?.derivation)
					throw new Error(`Missing derivation for ${strong}`);
				expect(entry.definitions.map((row) => row.language)).toEqual(["fr"]);
				const view = render(
					<WordCard
						word={entry.hebrew ?? entry.greek ?? ""}
						strongNumber={strong}
						sourceLanguage={sourceLanguage}
						language="fr"
						meanings={entry.definitions.map((row) => row.text)}
						derivation={entry.derivation}
						instances={[]}
						onInstanceClick={mock()}
					/>,
				);
				expect(await view.findByText(expected)).toBeTruthy();
				expect(
					view.queryByRole("heading", { name: "Étymologie / Dérivation" }),
				).toBeNull();
				fireEvent.click(view.getByRole("button", { name: "En savoir plus" }));
				expect(
					view.getByRole("heading", { name: "Étymologie / Dérivation" }),
				).toBeTruthy();
				if (strong === "H7225") {
					expect(entry.derivation).toBe("De la même origine que H7218");
					expect(view.getByText("De la même origine que H7218")).toBeTruthy();
					expect(view.queryByText("from the same as H7218")).toBeNull();
				} else {
					expect(entry.derivation).toMatch(/^Apparenté : .+/);
					expect(view.getByText(entry.derivation)).toBeTruthy();
				}
			},
		);
	});
}

test("WordCard preserves separators between Greek meanings", () => {
	const view = render(
		<WordCard
			word="ὁ"
			strongNumber="G3588"
			sourceLanguage="greek"
			language="en"
			meanings={["the/this/who"]}
			instances={[]}
			onInstanceClick={mock()}
		/>,
	);
	expect(view.getByText("The/this/who")).toBeTruthy();
});

for (const [language, related, from, root, more] of [
	["en", "Related:", "From:", "Root:", "More information"],
	["fr", "Apparenté :", "Issu de :", "Racine :", "En savoir plus"],
	["es", "Relacionado:", "De:", "Raíz:", "Más información"],
	["he", "קשור:", "מקור:", "שורש:", "מידע נוסף"],
] as const) {
	test(`WordCard localizes study controls and derivation labels in ${language}`, async () => {
		const props = {
			word: "ἀρχή",
			language,
			meanings: ["ἀρχή"],
			fullerMeanings: ["ἀρχή"],
			instances: [],
			onInstanceClick: mock(),
		};
		const view = render(<WordCard {...props} derivation="Related: ἄρχω" />);
		expect(view.queryByText(`${related} ἄρχω`)).toBeNull();
		fireEvent.click(view.getByRole("button", { name: more }));
		expect(await view.findByText(`${related} ἄρχω`)).toBeTruthy();
		view.rerender(<WordCard {...props} derivation="From: H1. Root: אב" />);
		expect(view.getByText(`${from} H1. ${root} אב`)).toBeTruthy();
	});
}

test("John 1:1 keeps long definitions available and shows the Greek verse gloss only in interlinear mode", async () => {
	await withStaticData(
		async (path) => {
			return Response.json(
				path.endsWith("/john.json")
					? {
							"1:1": [
								["In", "Dans"],
								["beginning", "commencement"],
								["was", "était"],
							],
						}
					: {},
			);
		},
		async () => {
			const long =
				"Une définition développée qui dépasse la longueur des sens courts et reste accessible dans les informations complémentaires.";
			const props = {
				word: "ἦν",
				isBesorah: true,
				verse: { book_id: "john", chapter: 1, verse: 1 },
				wordIndex: 2,
				language: "fr" as const,
				meanings: ["être", long],
				senseMeanings: ["était, existait", "Être."],
				instances: [],
				onInstanceClick: mock(),
			};
			const view = render(<WordCard {...props} sourceLanguage="greek" />);
			expect(view.queryByText(/^était$/i)).toBeNull();
			expect(
				view.getAllByRole("listitem").map((item) => item.textContent),
			).toEqual(["Être", "Était, existait"]);
			expect(view.queryByText(long)).toBeNull();
			fireEvent.click(view.getByRole("button", { name: "En savoir plus" }));
			expect(view.getByText(long)).toBeTruthy();
			view.rerender(
				<WordCard
					{...props}
					readingMode="interlinear"
					sourceLanguage="greek"
				/>,
			);
			expect(await view.findByText("était")).toBeTruthy();
			view.rerender(
				<WordCard
					{...props}
					readingMode="interlinear"
					sourceLanguage="hebrew"
					word="הַדָּבָר"
					meanings={["parole"]}
					senseMeanings={[]}
				/>,
			);
			expect(view.queryByText(/^était$/i)).toBeNull();
			expect(view.getAllByText("Parole").length).toBeGreaterThan(0);
		},
	);
});

for (const {
	entry,
	language,
	expected,
	excluded,
	highlighted,
} of interlinearFixtures) {
	test(`interlinear card shows ${entry.strong} meanings in ${language}`, async () => {
		await withStaticData(
			async () =>
				Response.json({
					"1:1": [["English only", null, entry.contextual?.gloss]],
				}),
			async () => {
				const view = render(
					<WordCard
						readingMode="interlinear"
						word={entry.surface ?? entry.lemma}
						wordEntry={entry}
						language={language}
						morph={entry.morph?.code}
						sourceLanguage={
							entry.sourceLanguage === "greek" ? "greek" : "hebrew"
						}
						verse={{ book_id: "genesis", chapter: 1, verse: 1 }}
						wordIndex={0}
						meanings={[]}
						instances={[]}
						onInstanceClick={mock()}
					/>,
				);
				if (entry.contextual) {
					const line = await view.findByText("En este versículo:");
					expect(line.textContent).toBe(
						`En este versículo: ${entry.contextual.gloss}`,
					);
					expect(view.getAllByText(entry.contextual.gloss)).toHaveLength(1);
				} else if (language === "es") {
					expect(view.queryByText("En este versículo:")).toBeNull();
				}
				const senses = await view.findAllByRole("listitem");
				expect(senses.map((item) => item.textContent)).toEqual(expected);
				for (const text of excluded ?? [])
					expect(view.container.textContent).not.toContain(text);
				if (highlighted)
					expect(
						senses
							.filter(
								(item) => item.style.borderInlineStartColor === "var(--accent)",
							)
							.map((item) => item.textContent),
					).toEqual([highlighted]);
				if (entry.strong === "H430") {
					fireEvent.click(
						view.getByRole("button", { name: "Ver más sentidos (1)" }),
					);
					expect(view.getByText("Magistrado")).toBeTruthy();
				}
				if (entry.strong === "H7462")
					expect(view.getAllByText("Ser un amigo especial")).toHaveLength(1);
				if (entry.strong === "H4430")
					expect(view.getByText("Arameo")).toBeTruthy();
				if (entry.strong === "G3056" && language === "es") {
					fireEvent.click(
						view.getByRole("button", { name: "Más información" }),
					);
					expect(view.getByText(/Detalle extenso/)).toBeTruthy();
				}
			},
		);
	});
}

test("interlinear names show a localized empty state and identify fallback text", async () => {
	const props = {
		word: "דָּוִד",
		morph: "HNp",
		language: "es" as const,
		readingMode: "interlinear" as const,
		meanings: [],
		instances: [],
		onInstanceClick: mock(),
	};
	const asset = {
		strong_number: "H1732",
		hebrew: props.word,
		translit_en: "David",
		occurrences_count: 1,
		definitions: [],
	};
	const view = render(
		<WordCard
			{...props}
			wordEntry={buildWordEntry({ language: "es", asset })}
		/>,
	);
	expect(
		await view.findByText("Definición no disponible · Nombre propio"),
	).toBeTruthy();
	view.rerender(
		<WordCard
			{...props}
			wordEntry={buildWordEntry({
				language: "es",
				asset: { ...asset, gloss: { en: "David" } },
			})}
		/>,
	);
	expect(view.getByText("En inglés")).toBeTruthy();
	expect(view.getByRole("listitem").textContent).toBe("David");
});

for (const { entry, language, expected, excluded } of normalWordFixtures) {
	test(`normal card shows ${entry.strong} meanings in ${language}`, async () => {
		const view = render(
			<WordCard
				word={entry.surface ?? entry.lemma}
				wordEntry={entry}
				strongNumber={entry.strong}
				transliteration={entry.transliteration}
				language={language}
				morph={entry.morph?.code}
				sourceLanguage={entry.sourceLanguage === "greek" ? "greek" : "hebrew"}
				meanings={[]}
				instances={[]}
				onInstanceClick={mock()}
			/>,
		);
		expect(
			(await view.findAllByRole("listitem")).map((item) => item.textContent),
		).toEqual(expected);
		for (const text of excluded)
			expect(view.container.textContent).not.toContain(text);
		if (entry.contextual)
			expect(view.queryByText(entry.contextual.gloss)).toBeNull();
		if (language === "he") expect(view.getByText("באנגלית")).toBeTruthy();
		else {
			expect(
				view.getByRole("button", { name: "Significados", pressed: true }),
			).toBeTruthy();
			expect(
				view.getByRole("button", { name: "Instancias", pressed: false }),
			).toBeTruthy();
		}
		if (entry.strong === "G3056") {
			expect(view.container.textContent).toContain("λόγοςG3056logosSustantivo");
			fireEvent.click(view.getByRole("button", { name: "Más información" }));
			const preview = view.getByText(/Detalle extenso/).textContent;
			expect(preview.length).toBeLessThanOrEqual(600);
			expect(preview).toEndWith("…");
			fireEvent.click(view.getByRole("button", { name: "Ver más" }));
			expect(view.getByText(/Detalle extenso/).textContent).toBe(
				entry.detail[0].paragraphs.join("\n\n"),
			);
		}
	});
}

test("normal card switches from Masoretic to Qumran and back", async () => {
	const view = render(
		<WordCard
			word="ראשית"
			strongNumber="H7225"
			language="es"
			meanings={["principio"]}
			hasQumranVariant
			qumranWord="דבר"
			qumranStrong="H1697"
			qumranMeanings={["palabra"]}
			instances={[]}
			onInstanceClick={mock()}
		/>,
	);
	fireEvent.click(view.getByRole("button", { name: "Qumrán" }));
	expect(view.getByText("H1697")).toBeTruthy();
	expect(view.getByText("Palabra")).toBeTruthy();
	expect(view.queryByText("Principio")).toBeNull();
	fireEvent.click(view.getByRole("button", { name: "Masorético" }));
	expect(view.getByText("H7225")).toBeTruthy();
	expect(await view.findByText("Principio")).toBeTruthy();
	expect(view.queryByText("Palabra")).toBeNull();
});

test("normal card shows eight senses in addition to the gloss before expansion", async () => {
	const view = render(
		<WordCard
			word="אֵל"
			language="es"
			meanings={["dios"]}
			senseMeanings={[
				"juez",
				"poderoso",
				"señor",
				"autoridad",
				"ángel",
				"gobernante",
				"divinidad",
				"magistrado",
				"fuerte",
			]}
			instances={[]}
			onInstanceClick={mock()}
		/>,
	);
	expect(await view.findAllByRole("listitem")).toHaveLength(9);
	expect(view.getByText("Magistrado")).toBeTruthy();
	expect(view.queryByText("Fuerte")).toBeNull();
	fireEvent.click(view.getByRole("button", { name: "Ver más sentidos (1)" }));
	expect(view.getByText("Fuerte")).toBeTruthy();
});

test("interlinear fallback details expand only on the Masoretic tab", () => {
	const definition = "Beginning of a period. ".repeat(32) + "Final sentence.";
	const view = render(
		<WordCard
			word="ראשית"
			language="en"
			readingMode="interlinear"
			meanings={["beginning", definition]}
			hasQumranVariant
			qumranWord="דבר"
			qumranMeanings={["word"]}
			instances={[]}
			onInstanceClick={mock()}
		/>,
	);
	fireEvent.click(view.getByRole("button", { name: "More information" }));
	expect(view.queryByText(/Final sentence/)).toBeNull();
	fireEvent.click(view.getByRole("button", { name: "Show more" }));
	expect(view.getByText(definition)).toBeTruthy();
	fireEvent.click(view.getByRole("button", { name: "Qumran" }));
	expect(view.getByText("Word")).toBeTruthy();
	expect(view.queryByText(/Final sentence/)).toBeNull();
	expect(view.queryByText("More information")).toBeNull();
	fireEvent.click(view.getByRole("button", { name: "Masoretic" }));
	expect(view.getByText("Beginning")).toBeTruthy();
});

test("blank study notes do not offer an empty disclosure", () => {
	const view = render(
		<WordCard
			word="ראשית"
			language="en"
			meanings={["beginning"]}
			studyMeanings={["  "]}
			instances={[]}
			onInstanceClick={mock()}
		/>,
	);
	expect(view.queryByText("More information")).toBeNull();
});

test("an untranslated Qumran variant does not borrow Masoretic metadata", () => {
	const view = render(
		<WordCard
			word="ראשית"
			strongNumber="H7225"
			transliteration="reshiyt"
			language="en"
			readingMode="interlinear"
			meanings={["beginning"]}
			hasQumranVariant
			showQumran
			qumranWord="דבר"
			qumranStrong="H1697"
			qumranMeanings={["—"]}
			instances={[{ verse: "gen 1:1", text: "" }]}
			onInstanceClick={mock()}
		/>,
	);
	expect(view.getByText("Definition unavailable")).toBeTruthy();
	expect(view.queryByText("reshiyt")).toBeNull();
	expect(view.queryByText("Instances")).toBeNull();
	fireEvent.click(view.getByRole("button", { name: "Masoretic" }));
	expect(view.getByText("reshiyt")).toBeTruthy();
	fireEvent.click(view.getByText("Instances"));
	expect(view.getByText("Gen 1:1")).toBeTruthy();
});

test("Greek Gospel cards show ranked Septuagint equivalents only for mapped words", async () => {
	await withStaticData(
		async (path) =>
			Response.json(
				path.endsWith("/lxx.json")
					? {
							G3056: [
								{
									id: "H1697",
									lemma: "דָּבָר",
									transliteration: "davar",
									en: "speech",
									es: "palabra",
									count: 668,
								},
								{
									id: "H561",
									lemma: "אֵמֶר",
									transliteration: "emer",
									en: "saying",
									es: "dicho",
									count: 10,
								},
							],
						}
					: {},
			),
		async () => {
			const card = (
				book_id: string,
				strong: string,
				source: "greek" | "hebrew" = "greek",
			) => (
				<WordCard
					word="λόγος"
					strongNumber={strong}
					sourceLanguage={source}
					verse={{ book_id, chapter: 1, verse: 1 }}
					meanings={["word"]}
					instances={[]}
					onInstanceClick={mock()}
				/>
			);
			const view = render(card("john", "G3056G"));
			const heading = "Hebrew equivalents (Septuagint)";
			const section = (await view.findByText(heading)).closest("section");
			const first = section?.querySelector("li");
			expect(first?.textContent).toContain("H1697");
			expect(first?.textContent).toContain("davar");
			expect(first?.textContent).toContain("speech");
			expect(first?.querySelector('[lang="he"]')?.getAttribute("dir")).toBe(
				"rtl",
			);
			expect(first?.textContent).toContain("×668");
			for (const hidden of [
				card("romans", "G3056G"),
				card("john", "G99999"),
				card("john", "G3056G", "hebrew"),
			]) {
				await act(async () => view.rerender(hidden));
				expect(view.queryByText(heading)).toBeNull();
			}
		},
	);
});
