import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cases, revision } from "../eval/commentary/fixture";
import { answer } from "../src/services/commentaryAnswer";
import { readShaulCheckout } from "../src/services/knowledge/corpus";
import { indexFromDocuments } from "../src/services/knowledge/index";

async function fixture(name: string) {
	const snapshot = await readShaulCheckout(join(import.meta.dir, "fixtures", name));
	return indexFromDocuments(snapshot, mkdtempSync(join(tmpdir(), "knowledge-evidence-")), revision);
}

test("cards follow the top ranks and precede their first matched section within the evidence budget", async () => {
	const index = await fixture("commentary-eval");
	for (const { q, queries } of cases) {
		for (const rewrite of [[], queries]) {
			const top = index.passages([q, ...rewrite]).slice(0, 3).map(({ source }) => source.sourceId);
			const items = index.evidence({ question: q, queries: rewrite, reference: null });
			expect(items.length).toBeLessThanOrEqual(9);
			for (const [i, item] of items.entries()) {
				expect(item.n).toBe(i + 1);
				if (item.role !== "card") continue;
				expect(top).toContain(item.source.sourceId);
				const matches = items.filter((other) => other.role === "passage" && other.source.sourceId === item.source.sourceId);
				if (matches.length) expect(items[i + 1]).toBe(matches[0]);
				expect(matches.some(({ text }) => text.startsWith("# Tesis "))).toBe(false);
			}
		}
	}
});

test("a matched thesis and conclusion each appear once in the answer prompt", async () => {
	const index = await fixture("shaul");
	let prompt = "";
	await answer(
		{ question: "Are believers under grace instead of under the law?", locale: "en", history: [], reference: null },
		{
			index,
			complete: async ({ purpose, messages }) => {
				if (purpose === "rewrite") return JSON.stringify({ queries: ["bajo la gracia", "Romanos 6"] });
				prompt = messages.at(-1)!.content;
				return "Grace frees the believer from the rule of sin [1].";
			},
		},
	);
	expect(prompt.match(/Estar bajo la gracia no anula/g)).toHaveLength(1);
	expect(prompt.match(/La gracia libra del dominio/g)).toHaveLength(1);
});
