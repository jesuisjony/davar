import { expect, test } from "bun:test";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("an isolated API validates references and fails open without verse counts", () => {
	const root = mkdtempSync(join(tmpdir(), "davar-canon-"));
	const copy = (name: string) => copyFileSync(join(import.meta.dir, "../src/services", name), join(root, name));
	const probe = () => {
		const run = Bun.spawnSync([process.execPath, "-e", `
			import { referenceExists as has } from "./referenceExists.ts";
			console.log(JSON.stringify([
				has("exodus", 20), has("deuteronomy", 6, 4, 9), has("matthew", 5, 17), has("james", 2),
				has("malachi", 4), has("malachi", 5, 3), has("john", 22), has("obadiah", 3, 7), has("mark", 17), has("john", 3, 16, 37)
			]));
		`], { cwd: root });
		expect(run.exitCode).toBe(0);
		return JSON.parse(run.stdout.toString());
	};
	try {
		copy("books.json");
		copy("referenceExists.ts");
		expect(probe()).toEqual(Array(10).fill(true));
		copy("verseCounts.json");
		expect(probe()).toEqual([true, true, true, true, true, false, false, false, false, false]);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
