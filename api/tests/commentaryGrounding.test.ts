import { expect, test } from "bun:test";
import { answer } from "../src/services/commentaryAnswer.js";
import type { ArticleSourceId, CorpusDigest } from "../src/services/knowledge/corpus.js";
import { referencedVerses } from "../src/services/verseSearch.js";

async function ask(question: string, title: string, text: string, draft: string, retry = draft, section: string | null = null) {
	const prompts: string[] = [];
	const result = await answer({ question, locale: "es", reference: null, history: [] }, {
		index: {
			revision: "fixture",
			digest: "fixture" as CorpusDigest,
			passages: () => [],
			source: () => null,
			evidence: () => [{
				n: 1, role: "passage", text,
				source: { kind: "article", sourceId: "fixture" as ArticleSourceId, title, attribution: "", section, url: "" },
			}],
		},
		complete: async ({ purpose, messages }) => {
			if (purpose === "rewrite") return '{"lang":"es","queries":[]}';
			prompts.push(messages.at(-1)!.content);
			return prompts.length === 1 ? draft : retry;
		},
	});
	if (result.kind !== "answered") throw new Error(result.kind);
	return { ...result, prompts };
}

const question = "¿Qué relación hay entre Tehilim 22 y la crucifixión?";

test("Q37 removes unsupported quotes after one retry and preserves normalized matches", async () => {
	const result = await ask(question, "Marcos 15", "El clamor, del justo. שָׁלוֹם לָכֶם",
		'El texto dice «despreciable corona», “burlona vestidura”, "mira del clamor", „el clamor del justo” y «שלום לכם» [1].');
	expect(result.prompts).toHaveLength(2);
	expect(result.prompts[1]).toContain("exact");
	expect(result.text).toBe("El texto dice despreciable corona, burlona vestidura, mira del clamor, „el clamor del justo” y «שלום לכם» [1].");
});

test("keeps an exact quote supplied on retry", async () => {
	const corrected = "El texto dice «el clamor del justo» [1].";
	const result = await ask(question, "Marcos 15", "El clamor del justo", "El texto dice «una frase inventada» [1].", corrected);
	expect(result.text).toBe(corrected);
});

test("Q14 identifies Mishlei as related when Rut is absent", async () => {
	const result = await ask("¿Qué enseña el libro de Rut sobre el goel (redentor)?", "Mishlei 23:10-11",
		"El redentor protege la herencia.", "El libro de Rut enseña que el redentor protege la herencia [1].");
	expect(result.text).toMatch(/no .*Rut/i);
	expect(result.text).toContain("El redentor protege la herencia.");
	expect(result.text).toMatch(/relacionad/i);
	expect(result.text).not.toContain("Rut enseña");
	expect(result.citations[0]?.title).toBe("Mishlei 23:10-11");
});

test("Q56 restores the requested verse instead of assigning Ivrim to Devarim", async () => {
	const result = await ask("¿Qué significa la circuncisión del corazón en Devarim 10:16?", "Devarim 30",
		"Ivrim 10:16: poner su Torah en la boca y el corazón", "En Deuteronomio 10:16 Elohim promete poner su Torah en la boca y el corazón para que se haga [2].");
	expect(result.text).toContain(referencedVerses("Devarim 10:16", "es")[0]!.text);
	expect(result.citations[0]?.kind).toBe("scripture");
});

test("a quote found in another passage cannot stand in for the named verse", async () => {
	const result = await ask("¿Qué dice Devarim 10:16?", "Ivrim 10:16", "Una frase de otra fuente",
		"Devarim 10:16 dice «una frase de otra fuente» [2].");
	expect(result.text).toContain(referencedVerses("Devarim 10:16", "es")[0]!.text);
	expect(result.citations[0]?.kind).toBe("scripture");
});

test("preserves a supported book attribution and exact quote without retry", async () => {
	const draft = "El libro de Rut enseña «una lección de fidelidad» [1].";
	const result = await ask("¿Qué enseña el libro de Rut?", "Rut 1", "Una lección de fidelidad.", draft);
	expect(result.text).toBe(draft);
	expect(result.prompts).toHaveLength(1);
});

test("Q67 keeps the answer about Yehoshua as a person", async () => {
	const draft = "La señal de Yoná anuncia la resurrección [1].";
	const result = await ask("¿Qué relación hay entre la señal de Yoná y lo que dice Yehoshua?", "Marcos", draft, draft);
	expect(result.text).toBe(draft);
});

test("Q47 accepts an uncited denial repeating the question", async () => {
	const draft = "No hay ningún versículo que diga «Dios ayuda a quien se ayuda».";
	const result = await ask('¿En qué versículo dice la Biblia "Dios ayuda a quien se ayuda"?', "Marcos", "Otro tema.", draft);
	expect(result.text).toBe(draft);
	expect(result.citations).toHaveLength(0);
});

test("Q56 checks quotes against both named verses", async () => {
	const result = await ask("¿Qué dicen Devarim 10:16 y Devarim 30:6?", "Ivrim", "en tu boca y en tu corazón",
		"Devarim 10:16 y Devarim 30:6 dicen «en tu boca y en tu corazón» [1].");
	expect(result.text).toContain(referencedVerses("Devarim 10:16", "es")[0]!.text);
	expect(result.text).not.toContain("en tu boca");
});

test("Q24 accepts uncited evidence gaps", async () => {
	for (const draft of ["No se dispone de evidencia que cite lo que dice Yaakov 2 acerca de la fe y las obras.", "No se cita Yaakov 2."]) {
		const result = await ask("¿Qué dice Yaakov 2?", "Marcos", "Otro tema.", draft);
		expect(result.text).toBe(draft);
	}
});

test("Q14 supplies related evidence even after an uncited gap", async () => {
	const result = await ask("¿Qué enseña el libro de Rut sobre el goel?", "Mishlei", "El goel protege la herencia.", "No hay evidencia sobre Rut.");
	expect(result.text).toContain("El goel protege la herencia.");
	expect(result.citations[0]?.title).toBe("Mishlei");
});

test("Q7 normalizes anchors and verse ranges", async () => {
	const result = await ask(question, "Mandamientos", "Mandamientos", "En #shemot 20, shemot 20_8-11 y devarim 5_12-15 [1].");
	expect(result.text).toBe("En shemot 20, shemot 20:8-11 y devarim 5:12-15 [1].");
});

test("Q30 retains a cited paraphrase when retry introduces a gap", async () => {
	const result = await ask("¿Qué significa Yehoshua?", "Nombre", "Salvación", "Yehoshua significa «la salvación» [1].",
		"No hay evidencia que defina el nombre. Juan relata otro suceso [1].");
	expect(result.text).toBe("Yehoshua significa la salvación [1].");
});

test("Q56 replaces an impossible range with the requested verse", async () => {
	const result = await ask("¿Qué dice Devarim 10:16?", "Ivrim", "en tu boca y en tu corazón",
		"En Devarim 30:16‑30 dice «en tu boca y en tu corazón» [2].");
	expect(result.text).toContain(referencedVerses("Devarim 10:16", "es")[0]!.text);
});

test("Q24 checks Spanish prose around a Hebrew quotation", async () => {
	const verse = "כָּכָה גַּם־הָאֱמוּנָה אִם־אֵין בָּהּ מַעֲשִׂים מֵתָה הִיא בְּעַצְמָהּ";
	const draft = `«${verse}» — la fe sin obras muere por sí misma [1].`;
	expect((await ask("¿Qué dice Yaakov 2?", "Yaakov", verse, draft)).text).toBe(draft);
});

test("Q14 includes only related prose", async () => {
	const result = await ask("¿Qué enseña el libro de Rut sobre el goel?", "Nota",
		"Tesis: El libro de Yojanán. ## Goel | goel | redentor |\n- El **goel** protege la herencia.", "Rut enseña esto [1].");
	expect(result.text).toContain("El goel protege la herencia.");
	expect(result.text).not.toMatch(/Yojanán|[|#*]/);
});

test("Q30 cites a lexical definition after repeated gaps", async () => {
	const gap = "Falta evidencia que explique el significado del nombre.";
	const result = await ask("¿Qué significa el nombre Yehoshua y por qué es importante?", "Nota",
		"| **(יהושע)** | _Yehoshúa_ | Nombre: יהוה salva / es salvación | Otro |", gap, gap, "Hoja léxica");
	expect(result.text).toContain("יהוה salva");
	expect(result.citations).toHaveLength(1);
});

test("Q30 and Q56 clean evidence labels", async () => {
	const result = await ask(question, "Nota", "El clamor", "El clamor [sin evidencia] [A9] [T2] [V1] [1].");
	expect(result.text).toBe("El clamor [1].");
});

test("Q70 accepts a denial followed by an explanation of missing evidence", async () => {
	const denial = "No, ningún capítulo de Bereshit indica que el fruto prohibido del Edén fuera una manzana. Los materiales citados hablan del jardín sin mencionar el fruto del Edén. Falta evidencia en los documentos proporcionados.";
	const result = await ask("¿Era una manzana el fruto del Edén?", "Bereshit", "El jardín del Edén.", denial);
	expect(result.text).toBe(denial);
	expect(result.prompts).toHaveLength(2);
});

test("Q1 and Q16 replace Spanish source labels and keep citations", async () => {
	const result = await ask("¿Qué enseña Bereshit?", "Bereshit", "La creación.",
		"El CARD de Bereshit indica la creación [1]. El mismo CARD señala el inicio [1]. Según la tesis del CARD, es el principio [1].");
	expect(result.text).toBe("La nota de Bereshit indica la creación [1]. La misma nota señala el inicio [1]. Según la tesis de la nota, es el principio [1].");
});

test("Ask cleans evidence labels on retry before renumbering citations", async () => {
	const result = await ask("¿Qué significa nacer de nuevo en Juan 3?", "Juan 3", "Nicodemo percibe la necesidad de nacer de arriba.",
		"Falta la cita.", "Nicodemo percibe la necesidad de nacer de arriba (CARD [1]).");
	expect(result.prompts).toHaveLength(2);
	expect(result.text).toBe("Nicodemo percibe la necesidad de nacer de arriba [1].");
});

test("Ask uses corpus names in prose and preserves the source quote and citation", async () => {
	const result = await ask("¿Qué dice el texto?", "Génesis", "Jacob y Abraham en Génesis.",
		"Jacob y Abraham en Génesis, Éxodo, Levítico, Números, Deuteronomio, Oseas, Salmo y Tehilam. «Jacob y Abraham en Génesis» [1].");
	expect(result.text).toBe("Yaakov y Avraham en Bereshit, Shemot, Vayikrá, Bamidbar, Devarim, Oseas, Tehilim y Tehilim. «Jacob y Abraham en Génesis» [1].");
	expect(result.citations[0]?.title).toBe("Génesis");
});

test("Ask normalizes divine names and English books outside quotes", async () => {
	const result = await ask("¿Qué dice el texto?", "Shemot", "Jehová es Dios.",
		'Yehová, Jehová, Yahveh y YHVH. Dios de Israel en Genesis, Exodus, Hosea y Psalms. “Jehová es Dios” y "Jehová es Dios" [1].');
	expect(result.text).toBe('יהוה, יהוה, יהוה y יהוה. Elohim de Israel en Bereshit, Shemot, Oseas y Tehilim. “Jehová es Dios” y "Jehová es Dios" [1].');
});

test("Q38 and Q54 repair Hebrew in prose using the evidence spelling", async () => {
	const result = await ask("¿Qué expresa el término?", "Teruá", "תְּרוּעָה",
		"En el texto de la enseñanza se encuentran las palabras ֲנֵס y טְרוּעָה [1].");
	expect(result.text).toBe("En el texto de la enseñanza se encuentran las palabras נֵס y תְּרוּעָה [1].");
});

test("Ask leaves other gods, ordinary nouns and ambiguous Hebrew spellings alone", async () => {
	const result = await ask("¿Qué dice el texto?", "Nota", "נֵס נֶס שָׁלוֹם",
		"El Dios de Egipto y otro Dios aparecen en los números del texto. נַס y שָׁלוּם [1].");
	expect(result.text).toBe("El Dios de Egipto y otro Dios aparecen en los números del texto. נַס y שָׁלוֹם [1].");
});

test("Q23, Q33 and Q55 use Ivrim in prose without rewriting quotations", async () => {
	const result = await ask("¿Qué dice el texto?", "Ivrim", "Hebreos 8",
		"Hebreos 8, Hebrews 9 e Ivrym 7. «Hebreos 8» [1].");
	expect(result.text).toBe("Ivrim 8, Ivrim 9 e Ivrim 7. «Hebreos 8» [1].");
});

test("directs a comparison to the matching Hebrew table rows", async () => {
	const result = await ask("¿Qué diferencia hay entre Shemot 20 y Devarim 5?", "Comparación",
		"| #shemot_20_8 | זכור | recordar | | #devarim_5_12 | שמור | guardar |", "Los mandatos difieren [1].");
	expect(result.text).toContain("Shemot 20:8 «זכור»");
	expect(result.text).toContain("Devarim 5:12 «שמור»");
	expect(result.prompts[0]).toContain("Compare the Hebrew expressions in #shemot_20_8 and #devarim_5_12");
});

test("restores reference punctuation in space-separated comparison ranges", async () => {
	const result = await ask(question, "Mandamientos", "Mandamientos",
		"Los textos de shemot 20 8‑11 y de devarim 5 12‑15 difieren en 2 000 palabras [1].");
	expect(result.text).toBe("Los textos de Shemot 20:8‑11 y de Devarim 5:12‑15 difieren en 2 000 palabras [1].");
});

test("capitalizes the comparison references copied from Hebrew table anchors", async () => {
	const result = await ask("¿Qué diferencia hay entre Shemot 20 y Devarim 5?", "Comparación",
		"| #shemot_20_8 | זכור | recordar | | #devarim_5_12 | שמור | guardar |", "El mandamiento en shemot 20:8‑11 dice זכור y en devarim 5:12‑15 dice שמור [1].");
	expect(result.text).toBe("El mandamiento en Shemot 20:8‑11 dice זכור y en Devarim 5:12‑15 dice שמור [1].");
});
