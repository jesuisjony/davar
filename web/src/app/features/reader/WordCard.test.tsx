import { afterEach, expect, mock, test } from "bun:test";
import {
	loadGreekLexiconEntry,
	loadLexiconEntry,
	resetStaticDataCachesForTests,
} from "../../services/staticData";
import { installTestDom } from "../../testDom";
import { WordCard } from "./WordCard";

installTestDom("http://localhost:5300/genesis/1/1");
const { cleanup, fireEvent, render } = await import("@testing-library/react");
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
		expect(await view.findByText(`${related} ἄρχω`)).toBeTruthy();
		expect(view.getByRole("button", { name: more })).toBeTruthy();
		view.rerender(<WordCard {...props} derivation="From: H1. Root: אב" />);
		expect(view.getByText(`${from} H1. ${root} אב`)).toBeTruthy();
	});
}

test("John 1:1 ranks matching senses, keeps long definitions available and avoids Greek glosses on Hutter", async () => {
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
			expect(await view.findByText("Était")).toBeTruthy();
			expect(
				view.getAllByRole("listitem").map((item) => item.textContent),
			).toEqual(["Était, existait", "Être"]);
			expect(view.queryByText(long)).toBeNull();
			fireEvent.click(view.getByRole("button", { name: "En savoir plus" }));
			expect(view.getByText(long)).toBeTruthy();
			view.rerender(
				<WordCard
					{...props}
					sourceLanguage="hebrew"
					word="הַדָּבָר"
					meanings={["parole"]}
					senseMeanings={[]}
				/>,
			);
			expect(view.queryByText("Était")).toBeNull();
			expect(view.getAllByText("Parole").length).toBeGreaterThan(0);
		},
	);
});
