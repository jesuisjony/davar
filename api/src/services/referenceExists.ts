import { readFileSync } from "node:fs";
import { join } from "node:path";
import books from "./books.json";

function loadVerseCounts(): Record<string, number[]> {
	try {
		return JSON.parse(readFileSync(join(import.meta.dir, "verseCounts.json"), "utf8")) ?? {};
	} catch {
		return {};
	}
}

const verseCounts = loadVerseCounts();

export function referenceExists(id: string, chapter: number, verse?: number, end = verse): boolean {
	if (!books.some((book) => book.id === id) || chapter < 1) return false;
	if (verse !== undefined && (verse < 1 || end === undefined || end < verse)) return false;
	const chapters = verseCounts[id];
	if (!chapters?.length) return true;
	const count = chapters[chapter - 1];
	return count !== undefined && (end === undefined || end <= count);
}
