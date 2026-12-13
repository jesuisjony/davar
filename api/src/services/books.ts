import registry from "./books.json";

export const BOOK_IDS: ReadonlySet<string> = new Set(registry.map((book) => book.id));

export const SPANISH_BOOK_NAMES: ReadonlyMap<string, string> = new Map(
	registry.map((book) => [book.id, book.ts2009?.spanish ?? book.spanish_name]),
);
