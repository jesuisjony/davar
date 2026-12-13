import { describe, expect, test } from "bun:test";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const API = join(import.meta.dir, "..");

const PROBE = `
import { validateCommentaryContext } from "./src/services/context.ts";
import "./src/services/knowledge/index.ts";
const verse = (book_id) => ({ schema_version: 1, kind: "verse", edition_id: "ts2009", reference: { system_id: "davar-v1", kind: "verse", book_id, chapter: 1, verse: 1 } });
const outcome = (context) => { try { return validateCommentaryContext(context)?.reference?.book_id ?? null; } catch (error) { return error.code; } };
console.log(JSON.stringify([outcome(null), outcome(verse("genesis")), outcome(verse("atlantis"))]));
`;

describe("book registry", () => {
	test("the api copy matches the repository registry", () => {
		expect(readFileSync(join(API, "src", "services", "books.json"), "utf8")).toBe(
			readFileSync(join(API, "..", "data", "knowledge", "registries", "books.json"), "utf8"),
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
