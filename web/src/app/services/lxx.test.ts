import { expect, test } from "bun:test";
import { loadLxx, lxxHeading } from "@davar/shared/lxx";

test("Gospel cards share the release mapping and select the current gloss", async () => {
	const paths: string[] = [];
	const fetchJson = async <T>(path: string): Promise<T> => {
		paths.push(path);
		return Bun.file(`${import.meta.dir}/../../../../data/greek/preview/${path}`).json();
	};
	const read = (book: string, strong: string, lang = "en") =>
		loadLxx(book, strong, lang, fetchJson);

	expect(await read("Romans", "G3056")).toEqual([]);
	expect(await read("John", "H3056")).toEqual([]);
	expect(paths).toEqual([]);
	expect((await read("john", "G3056G"))[0]).toMatchObject({
		id: "H1697", gloss: "word", count: 668,
	});
	expect((await read("Mark", "G3056", "es"))[0].gloss).toBe("palabra");
	expect((await read("Luke", "G3056", "fr"))[0].gloss).toBe("parole");
	expect((await read("Matthew", "G4982"))[0].id).toBe("H3467");
	expect(await read("John", "G99999")).toEqual([]);
	expect(paths).toHaveLength(1);
	expect(lxxHeading("he")).toContain("תרגום השבעים");
});

test("a failed request hides the section and allows a retry", async () => {
	let calls = 0;
	const offline = async () => {
		calls++;
		throw new Error("offline");
	};
	for (const book of ["John", "Luke"]) {
		expect(await loadLxx(book, "G3056", "en", offline)).toEqual([]);
	}
	expect(calls).toBe(2);
});
