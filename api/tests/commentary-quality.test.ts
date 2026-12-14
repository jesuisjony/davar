import { expect, test } from "bun:test";
import { qualityIssues } from "../eval/commentary/quality";
import type { AnswerOutcome } from "../src/services/commentaryAnswer";

const sources = ["one", "two", "three"];
const response: Extract<AnswerOutcome, { kind: "answered" }> = {
	kind: "answered",
	text: "En la expresión, ben es hijo, ha es el artículo y Elohim significa Dios.",
	citations: sources.map((source_id) => ({
		source_id,
		kind: "article",
		title: "Title",
		source_url: "",
		revision: "",
		attribution: "",
		excerpt: "",
	})),
	trace: {
		questionKind: "definition",
		evidence: sources.map((source_id) => ({ source_id, anchor: "", sha256: "" })),
		attempts: [],
		chosen: null,
		prompt: { system: "", messages: [] },
	},
};

test("answer checks distinguish the language of the question, answer and chips", () => {
	expect(qualityIssues("ben-es", "es", response, "es")).toEqual([]);
	expect(qualityIssues("ben-es", "es", response, "en")).toEqual(["chip_language"]);
	expect(qualityIssues("ben-en", "en", response, "es")).toEqual(["answer_language"]);
});

test("a phrase translation and repeated citations do not satisfy a definition", () => {
	const thin = {
		...response,
		text: "Ben ha Elohim es el Hijo de Dios.",
		citations: Array(3).fill(response.citations[0]),
	};
	expect(qualityIssues("ben-es", "es", thin, "es")).toEqual(["source_count", "word_breakdown"]);
	const trace = { ...response.trace, evidence: response.trace.evidence.slice(0, 2) };
	expect(qualityIssues("ben-es", "es", { ...thin, trace }, "es")).toEqual(["word_breakdown"]);
});
