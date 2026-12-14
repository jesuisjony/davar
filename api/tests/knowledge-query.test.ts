import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { ftsQuery } from "../src/services/knowledge/query";

test("question filler contributes no FTS terms", () => {
	for (const filler of ["¿Qué significa?", "Que sginifica", "What does it mean?", "מָה פֵּרוּשׁ"]) {
		expect(ftsQuery(filler)).toBe("");
	}
});

test("title variants stay together as phrases", () => {
	for (const title of ["ben ha elohim", "benhaElohim", "Ben Ha’Elohim", "Bar Eloha", "בֶּן הָאֱלֹהִים"]) {
		const terms = ftsQuery(title).split(" OR ");
		expect(terms).toContain('"ben haelohim"');
		expect(terms).toContain('"ben ha elohim"');
		expect(terms).not.toContain('"ben"');
	}
	for (const title of ["bene ha'elohim", "b'nei elohim", "Bnei HaElohim", "בני האלהים"]) {
		expect(ftsQuery(title)).toContain('"benei elohim"');
	}
	expect(ftsQuery("בן האדם")).toContain('"ben haadam"');
	expect(ftsQuery('"Juan 10"')).toBe('"juan 10"');
	expect(ftsQuery('"Juan 5:17"')).toBe('"juan 5 17"');
});

test("prefix variants match in both directions", () => {
	for (const prefix of ["ha", "ve", "be", "le"]) {
		expect(ftsQuery(prefix + " kodesh")).toBe(ftsQuery(prefix + "kodesh"));
		expect(ftsQuery(prefix + "’kodesh")).toContain('"' + prefix + 'kodesh"');
	}
});

test("FTS matches a mistyped ending", () => {
	using db = new Database(":memory:");
	db.run("CREATE VIRTUAL TABLE notes USING fts5(text)");
	db.run("INSERT INTO notes VALUES ('teshuva')");
	expect(db.query("SELECT text FROM notes WHERE notes MATCH ?").get(ftsQuery("teshuvo"))).toEqual({ text: "teshuva" });
});
