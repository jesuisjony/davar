import { describe, expect, test } from "bun:test";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const API = join(import.meta.dir, "..");

const PROBE = `
import { validateCommentaryContext } from "./src/services/context.ts";
import "./src/services/knowledge/index.ts";
import "./src/services/knowledge/corpus.ts";
const verse = (book_id) => ({ schema_version: 1, kind: "verse", edition_id: "ts2009", reference: { system_id: "davar-v1", kind: "verse", book_id, chapter: 1, verse: 1 } });
const outcome = (context) => { try { return validateCommentaryContext(context)?.reference?.book_id ?? null; } catch (error) { return error.code; } };
console.log(JSON.stringify([outcome(null), outcome(verse("genesis")), outcome(verse("atlantis"))]));
`;

describe("bundled registries", () => {
	test.each([
		["src/services/books.json", "books.json"],
		["src/services/knowledge/reference-mappings.json", "reference-mappings.json"],
	])("the api copy %s matches the repository registry %s", (copy, registry) => {
		expect(readFileSync(join(API, copy), "utf8")).toBe(
			readFileSync(join(API, "..", "data", "knowledge", "registries", registry), "utf8"),
		);
	});

	test("an api deployed on its own validates commentary context without the repository data folder", () => {
		const root = mkdtempSync(join(tmpdir(), "davar-api-alone-"));
		try {
			cpSync(join(API, "src"), join(root, "src"), { recursive: true });
			cpSync(join(API, "package.json"), join(root, "package.json"));
			symlinkSync(join(API, "node_modules"), join(root, "node_modules"));
			const run = Bun.spawnSync([process.execPath, "-e", PROBE], { cwd: root, env: { PATH: process.env.PATH ?? "" } });
			expect(run.stderr.toString()).toBe("");
			expect(JSON.parse(run.stdout.toString())).toEqual([null, "genesis", "invalid_reference"]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});

test("bundled verse counts match the union of repository editions", async () => {
	const { buildVerseCounts } = await import("../src/jobs/build-verse-counts.js");
	expect(await Bun.file(join(API, "src/services/verseCounts.json")).json()).toEqual(buildVerseCounts());
});
