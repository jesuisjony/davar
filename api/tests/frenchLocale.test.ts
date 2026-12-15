import { expect, test } from "bun:test";
import { answerLocale, coverageResponse, detectLanguage } from "../src/services/commentaryText";

test("French commentary and coverage messages", () => {
	expect(answerLocale("fr", "Que signifie la foi ?")).toBe("fr");
	expect(detectLanguage("Les disciples sont dans la ville avec leurs amis.")).toBe("fr");
	expect(coverageResponse("fr")).toContain("Aucun passage");
});
