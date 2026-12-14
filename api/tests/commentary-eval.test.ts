import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cases, revision } from "../eval/commentary/fixture";
import { readShaulCheckout } from "../src/services/knowledge/corpus";
import { indexFromDocuments } from "../src/services/knowledge/index";
import baseline from "./fixtures/commentary-eval/baseline.json";

test("commentary section recall and wasted evidence slots", async () => {
	const snapshot = await readShaulCheckout(join(import.meta.dir, "fixtures/commentary-eval"));
	expect(String(snapshot.digest)).toBe("14e411ecc30385f7c31f3c22761abdde17d699c674dc627cc1f9fcb2177e0426");
	const index = indexFromDocuments(snapshot, mkdtempSync(join(tmpdir(), "commentary-eval-")), revision);
	const stubs = new Set(
		snapshot.documents
			.filter((doc) => doc.kind === "article" && doc.body.trim().split(/\s+/).length < 100)
			.map((doc) => doc.sourceId),
	);
	for (const mode of ["raw", "replay"] as const) {
		let hits = 0;
		let total = 0;
		let waste = 0;
		console.log(mode, " | sections | wasted | question");
		for (const { q, queries, expected } of cases) {
			for (const key of expected) {
				const [source, section] = key.split("#");
				expect(index.source(source!, section)).not.toBeNull();
			}
			const evidence = index.evidence({ question: q, queries: mode === "raw" ? [] : queries, reference: null });
			const sections = new Set<string>();
			let wasted = 0;
			for (const { source } of evidence) {
				if (source.kind !== "article") continue;
				sections.add(source.sourceId + "#" + source.section);
				if (stubs.has(source.sourceId) || /^(Ver también|Créditos|Conexiones)/i.test(source.section ?? "")) wasted++;
			}
			const found = expected.filter((key) => sections.has(key)).length;
			console.log(`${found === expected.length ? "HIT " : "miss"} | ${found}/${expected.length} | ${wasted} | ${q}`);
			hits += found;
			total += expected.length;
			waste += wasted;
		}
		console.log(`${mode} recall ${hits}/${total}, wasted slots ${waste}`);
		expect(total).toBe(baseline[mode].total);
		expect(hits).toBeGreaterThanOrEqual(baseline[mode].hits);
		expect(waste).toBeLessThanOrEqual(baseline[mode].waste);
	}
});

test("raw title variants retrieve the Ben HaElohim section without rewrites", async () => {
	const snapshot = await readShaulCheckout(join(import.meta.dir, "fixtures/commentary-eval"));
	const index = indexFromDocuments(snapshot, mkdtempSync(join(tmpdir(), "commentary-titles-")), revision);
	const questions = [
		...cases.filter(({ id }) => id.startsWith("ben-")).map(({ q }) => q),
		"Ben Ha’Elohim",
		"Bar Eloha",
		"מָה פֵּרוּשׁ בֶּן הָאֱלֹהִים?",
	];
	for (const question of questions) {
		const evidence = index.evidence({ question, queries: [], reference: null });
		const sections = evidence.flatMap(({ source }) => source.kind === "article" ? [source.sourceId + "#" + source.section] : []);
		expect(sections, question).toContain("shaul:content/besorah/juan_conceptos_deidad#Ben HaElohim / Bar Elohim (בן האלהים)");
	}
});
