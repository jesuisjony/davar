import { expect, test } from "bun:test";
import { answer, simulatedAnswer } from "../src/services/commentaryAnswer.js";

const request = { locale: "es", reference: null, history: [] } as const;

for (const [question, reference] of [
	["¿Qué dice Malaquías 5:3?", "Malaquías 5:3"],
	["¿Qué dijo Yehoshua sobre el Shabat en Juan 22?", "Juan 22"],
	["¿Qué dice el libro de Abdías en el capítulo 3, versículo 7?", "Abdías 3:7"],
	["¿En qué versículo de 3 Corintios explica Pablo cómo celebrar Janucá?", "3 Corintios"],
	["¿Qué dice en Marcos 17?", "Marcos 17"],
	["Compara Juan 3:16 con Mateo 12:39-99", "Mateo 12:39-99"],
	["¿Qué dice Juan 3:99?", "Juan 3:99"],
]) {
	test(question, async () => {
		const result = await answer({ ...request, question }, { index: null, complete: async () => {
			throw new Error("Unexpected model call");
		} });
		expect(result).toEqual({ kind: "no_evidence", text: `La referencia ${reference} no existe.` });
	});
}

for (const question of ["Malají 4", "Yoel 3", "Yoel 4", "Mateo 12:39-40", "Devarim 6:4-9", "Yirmeyahu 31:31-34", "1 Shemuel 3", "John 3:16"]) {
	test(`keeps ${question}`, async () => {
		const result = await simulatedAnswer({ ...request, question }, null, "ok");
		expect(result.kind).toBe("answered");
	});
}
