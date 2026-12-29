import { expect, test } from "bun:test";
import { join } from "node:path";
import {
	greekLexiconPath,
	greekLexiconShardPath,
} from "../../shared/greekBesorah";
import type { LexiconEntryShard } from "../../shared/lexiconAssets";
import {
	interlinearGlossesPath,
	lexiconEntryAssetPath,
} from "../../shared/staticDataPaths";

const asset = (path: string) =>
	Bun.file(join(import.meta.dir, "../public/data", path)).json();

test("Genesis 1:1 and John 1:1 have English, Spanish and French glosses", async () => {
	const glosses = await asset(interlinearGlossesPath());
	const genesis = ["H7225", "H1254", "H430", "H853", "H8064", "H776"];
	const john = [
		"G1722",
		"G0746",
		"G1510",
		"G3588",
		"G3056",
		"G2532",
		"G4314",
		"G2316",
	];
	for (const strong of [...genesis, ...john]) {
		for (const language of ["en", "es", "fr"]) {
			expect(glosses[strong][language]).toMatch(/\S/);
		}
	}
});

test("Hebrew lexicon shards include French definitions and derivations", async () => {
	for (const strong of ["H7225", "H1254", "H430"]) {
		const shard: LexiconEntryShard = await asset(lexiconEntryAssetPath(strong));
		const entry = shard[strong];
		expect(entry.definitions.some((row) => row.text_fr?.trim())).toBe(true);
		expect(entry.derivation).toMatch(/\S/);
	}
});

test("Greek shards match the enriched release lexicon", async () => {
	const lexicon = await asset(greekLexiconPath());
	for (const strong of ["G3056", "G0746", "G2316"]) {
		const shard = await asset(greekLexiconShardPath(strong));
		expect(shard[strong]).toEqual(lexicon[strong]);
		expect(shard[strong].definitions.fr.short).toMatch(/\S/);
		expect(shard[strong].derivation).toMatch(/\S/);
	}
});

test("extended Greek identifiers keep their own gloss", async () => {
	const glosses = await asset(interlinearGlossesPath());
	expect(glosses.G20447.en).toBe("stoppage");
	expect(glosses.G20447).not.toEqual(glosses.G2044);
});
