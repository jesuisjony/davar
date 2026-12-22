import { expect, test } from "bun:test";
import { checkAnswer, answer } from "../src/services/commentaryAnswer.js";
import type { EvidenceItem } from "../src/services/knowledge/index.js";
import { namedChapters, searchVerses, versesForQuestion } from "../src/services/verseSearch.js";

function scripture(item: EvidenceItem) {
	if (item.source.kind !== "scripture") throw new Error("expected a verse");
	return item.source;
}

function hasVerse(items: EvidenceItem[], bookId: string, chapter: number, verse: number): EvidenceItem | undefined {
	return items.find((item) => {
		const source = scripture(item);
		return source.bookId === bookId && source.chapter === chapter && source.verse === verse;
	});
}

test("text-fact questions retrieve the verse that states the fact", () => {
	const amalekite = "El que dijo que mató a Shaul rey de Israel, ¿de dónde era?";
	const spanish = searchVerses(amalekite, "es");
	const english = searchVerses("The man who said he killed Saul king of Israel, where was he from?", "en");
	for (const hits of [spanish, english]) {
		expect(hasVerse(hits, "samuel2", 1, 8)?.text.toLowerCase()).toContain("amalek");
		expect(hasVerse(hits, "samuel2", 1, 13)?.text.toLowerCase()).toContain("amalek");
	}
	expect(hasVerse(spanish, "samuel2", 1, 8)?.source.title).toBe("2 Samuel 1:8");
	expect(hasVerse(spanish, "samuel2", 1, 13)?.source.title).toBe("2 Samuel 1:13");
	expect(hasVerse(english, "samuel2", 1, 8)?.source.title).toBe("2 Samuel 1:8");

	const goliath = searchVerses("¿Quién mató a Goliat?", "es");
	const goliathEn = searchVerses("Who killed Goliath?", "en");
	for (const hits of [goliath, goliathEn]) {
		expect(hits.some((item) => scripture(item).bookId === "samuel1" && scripture(item).chapter === 17 && /goliat/i.test(item.text))).toBe(true);
		expect(hits.some((item) => scripture(item).bookId === "samuel1" && scripture(item).chapter === 17 && /david/i.test(item.text) && /mat/i.test(item.text))).toBe(true);
	}

	const plain = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
	const supportsImmersion = (item: EvidenceItem) => {
		const text = plain(item.text);
		return text.includes("sumerg") && text.includes("iojan") && text.includes("yeshua");
	};
	const immersed = searchVerses("¿Quién sumergió a Yeshúa?", "es");
	const immersedEn = searchVerses("Who immersed Yeshua?", "en");
	const spanishImmersion = hasVerse(immersed, "matthew", 3, 13);
	const englishImmersion = hasVerse(immersedEn, "matthew", 3, 13);
	expect(spanishImmersion !== undefined && supportsImmersion(spanishImmersion)).toBe(true);
	expect(englishImmersion !== undefined && supportsImmersion(englishImmersion)).toBe(true);
	expect(hasVerse(immersed, "matthew", 3, 13)?.source.title).toBe("Mateo 3:13");
	expect(hasVerse(immersedEn, "matthew", 3, 13)?.source.title).toBe("Matthew 3:13");

	const jonah = searchVerses("¿A qué ciudad envió YHWH a Ionah?", "es");
	const jonahEn = searchVerses("What city was Jonah sent to?", "en");
	expect(hasVerse(jonah, "jonah", 1, 2)?.text.toLowerCase()).toMatch(/ninev/);
	expect(hasVerse(jonahEn, "jonah", 1, 2)?.text.toLowerCase()).toMatch(/ninev/);
	expect(hasVerse(jonah, "jonah", 1, 2)?.source.title).toBe("Jonás 1:2");
	expect(hasVerse(jonahEn, "jonah", 1, 2)?.source.title).toBe("Jonah 1:2");
});

test("a narrative answer cites those verses and rejects an invented reference", async () => {
	const question = "El que dijo que mató a Shaul rey de Israel, ¿de dónde era?";
	const hits = searchVerses(question, "es");
	const marker = (verse: number) => hasVerse(hits, "samuel2", 1, verse)!.n;
	let prompt = "";
	const outcome = await answer(
		{ question, locale: "es", reference: null, history: [] },
		{
			index: null,
			complete: async (call) => {
				prompt = call.messages.at(-1)?.content ?? "";
				return `El hombre era un amalekita, como dice el texto en 2 Samuel 1:8 y en 2 Samuel 1:13 [${marker(8)}][${marker(13)}].`;
			},
		},
	);
	expect(prompt).toContain("[V]");
	expect(prompt).toContain("2 Samuel 1:8");
	expect(prompt).toContain("2 Samuel 1:13");
	expect(outcome.kind).toBe("answered");
	if (outcome.kind !== "answered") return;
	expect(outcome.trace.questionKind).toBe("narrative");
	expect(outcome.citations.map((citation) => citation.title)).toEqual(
		expect.arrayContaining(["2 Samuel 1:8", "2 Samuel 1:13"]),
	);
	expect(outcome.citations.every((citation) => citation.kind === "scripture")).toBe(true);
	expect(outcome.citations.every((citation) => citation.attribution.includes("Natanael Doldan"))).toBe(true);

	const evidence = "2 Samuel 1:8\nAmalekí soy yo";
	expect(checkAnswer("El hombre era un amalekita, como dice 2 Samuel 1:8 [1].", 1, "es", 175, evidence).defects)
		.not.toContain("invented_reference");
	expect(checkAnswer("El hombre era de Gat, como dice 3 Samuel 9:9 [1].", 1, "es", 175, evidence).defects)
		.toContain("invented_reference");
});

test("a teaching question with no notes does not invent a verse search", async () => {
	const outcome = await answer(
		{ question: "¿Jesús abolió la Torá en la cruz?", locale: "es", reference: null, history: [] },
		{ index: null, complete: async () => "No [1]." },
	);
	expect(outcome.kind).toBe("no_evidence");
});

test("named chapters resolve to note names even without a TTH translation", () => {
	expect(namedChapters("Vayikrá 16, Hebrews 8 y Devarim 5:12-15")).toEqual([
		{ book: "vayikra", chapter: 16 },
		{ book: "hebreos", chapter: 8 },
		{ book: "devarim", chapter: 5 },
	]);
});

test("general questions include each named verse once and preserve both passages within the limit", () => {
	const verses = versesForQuestion("Mateo 12:39–40 y Mateo 12:40", "es", "general");
	expect(verses.map((item) => item.source.title)).toEqual(["Mateo 12:39", "Mateo 12:40"]);
	const comparison = versesForQuestion("Juan 1:1-10000 y Mateo 3:13", "es", "general");
	expect(comparison).toHaveLength(6);
	expect(hasVerse(comparison, "matthew", 3, 13)).toBeDefined();
});

test("note anchors and empty markers leave only the supported citation", () => {
	const check = checkAnswer("Los mandamientos de #Shemot_20 y #Devarim 5 [ ] [#2].", 2, "es");
	expect(checkAnswer("#1_Shemuel_3 [#1]", 1, "es").text).toBe("1 Shemuel 3 [1]");
	expect(check.text).toBe("Los mandamientos de Shemot 20 y Devarim 5 [2].");
	expect(check.defects).toEqual([]);
});

test("retrieved passages keep an uncited gap answer without excusing unsupported claims", async () => {
	const request = { question: "¿Qué dice Mateo 12:39?", locale: "es", reference: null, history: [] } as const;
	const reply = (text: string) => answer(request, { index: null, complete: async () => text });
	for (const text of ["El material no aborda esa cuestión.", "No existe tal versículo."]) {
		expect(await reply(text + " [ ]")).toMatchObject({ kind: "answered", text, citations: [] });
	}
	expect((await reply("No hay evidencia, pero Mateo dice lo contrario.")).kind).toBe("rejected");
	expect((await reply("El material no aborda esa cuestión. El texto dice lo contrario.")).kind).toBe("rejected");
});

test("a named verse supplies the requested TTH gloss separately from its wording", () => {
	const [item] = versesForQuestion("¿Qué significa Yeshúa en Matityahu 1:21?", "es", "definition");
	expect(item?.footnotes).toContain("Yeshúa:");
	expect(item?.footnotes).not.toContain("torceduras:");
	expect(item?.text).not.toContain("Yeshúa:");
});
