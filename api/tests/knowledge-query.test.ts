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

test("function words drop out without breaking title variants", () => {
	expect(ftsQuery("el la los las con por para entre sobre")).toBe("");
	expect(ftsQuery("the and or with by from about between")).toBe("");
	expect(ftsQuery("son of man")).toContain('"ben haadam"');
});

test("chapter searches keep each number with its book", () => {
	using db = new Database(":memory:");
	db.run("CREATE VIRTUAL TABLE notes USING fts5(text)");
	db.run("INSERT INTO notes VALUES ('Shemot 20'), ('Devarim 5:12'), ('Devarim 20'), ('Shemot 5')");
	const query = ftsQuery("entre Shemot 20 y los de Devarim 5");
	expect(db.query("SELECT text FROM notes WHERE notes MATCH ? ORDER BY rowid").all(query)).toEqual([
		{ text: "Shemot 20" },
		{ text: "Devarim 5:12" },
	]);
	expect(ftsQuery("Mateo 12:39-40")).toBe(ftsQuery("Mateo 12:39"));
	expect(ftsQuery("Juan 5:17")).toContain('"juan 5 17"');
});
