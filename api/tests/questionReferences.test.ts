import { expect, test } from "bun:test";
import { simulatedAnswer } from "../src/services/commentaryAnswer.js";

const request = { locale: "es", reference: null, history: [] } as const;

for (const question of ["Malají 4", "Yoel 3", "Yoel 4", "Mateo 12:39-40", "Devarim 6:4-9", "Yirmeyahu 31:31-34", "1 Shemuel 3", "John 3:16"]) {
	test(`keeps ${question}`, async () => {
		const result = await simulatedAnswer({ ...request, question }, null, "ok");
		expect(result.kind).toBe("answered");
	});
}

for (const [question, locale, text] of [
	["Corinthians 3", "en", "The reference Corinthians 3 does not exist."],
	["Shemuel 1 32:1", "en", "The reference Shemuel 1 32:1 does not exist."],
	["Malachi 5", "fr", "La référence Malachi 5 n’existe pas."],
	["John 22", "he", "מראה המקום John 22 אינו קיים."],
] as const) {
	test(`corrects ${question} in ${locale}`, async () => {
		const result = await simulatedAnswer({ ...request, locale, question }, null, "ok");
		expect(result).toEqual({ kind: "no_evidence", text });
	});
}
