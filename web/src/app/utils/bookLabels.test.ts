import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BOOK_LABELS, displayBookName, hebrewBookName } from "./bookLabels";

const registry = JSON.parse(
	readFileSync(
		join(import.meta.dir, "../../../../data/knowledge/registries/books.json"),
		"utf8",
	),
) as { name: string; hebrew_name: string; spanish_name: string }[];

test("book labels match the canonical registry", () => {
	expect(BOOK_LABELS).toEqual(
		Object.fromEntries(
			registry.map((book) => [
				book.name.toLowerCase(),
				{ hebrew: book.hebrew_name, spanish: book.spanish_name },
			]),
		),
	);
});

test("the hebrew book name is known before the book list loads", () => {
	expect(hebrewBookName("Genesis", [], "hebrew")).toBe("בראשית");
	expect(hebrewBookName("Kings1", [], "hebrew")).toBe(
		BOOK_LABELS.kings1.hebrew,
	);
});

test("the greek besorah name is known before the book list loads", () => {
	expect(hebrewBookName("Matthew", [], "greek")).not.toBe(
		BOOK_LABELS.matthew.hebrew,
	);
	expect(hebrewBookName("Genesis", [], "greek")).toBe("בראשית");
});

test("the spanish display name is known before the book list loads", () => {
	expect(displayBookName("Genesis", [], "es")).toBe("Génesis");
	expect(displayBookName("John1", [], "en")).toBe("1 John");
});

test("loaded book labels win over the static table", () => {
	const loaded = [
		{
			id: "genesis",
			name: "Genesis",
			hebrew_name: "loaded",
			spanish_name: "cargado",
			section: "torah",
		},
	];
	expect(hebrewBookName("Genesis", loaded, "hebrew")).toBe("loaded");
	expect(displayBookName("Genesis", loaded, "es")).toBe("cargado");
});
