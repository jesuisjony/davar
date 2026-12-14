import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ANSWER_LOCALES, coverageResponse } from "../services/commentaryText.js";
import { SCRIPTURE_ATTRIBUTION } from "../services/scripture.js";
import { searchVerses } from "../services/verseSearch.js";
import { result, safe } from "./result.js";

const verse = z.object({
	n: z.number().int(),
	book_id: z.string(),
	chapter: z.number().int(),
	verse: z.number().int(),
	title: z.string(),
	text: z.string(),
	url: z.string(),
});

export function registerVerseSearch(server: McpServer) {
	server.registerTool(
		"search_verses",
		{
			title: "Search Bible verses",
			description:
				"Search the Spanish TTH text of the Tanaj and Besorah for who-did-what or where-from questions. Returns the verses with book, chapter, and verse. Cite only those verses and always display the attribution.",
			annotations: { readOnlyHint: true },
			inputSchema: {
				query: z.string().trim().min(1).max(500),
				locale: z.enum(ANSWER_LOCALES).default("es"),
				limit: z.number().int().min(1).max(8).default(6),
			},
			outputSchema: {
				coverage: z.enum(["ok", "none"]),
				attribution: z.string(),
				verses: z.array(verse),
				usage_rules: z.string(),
				response: z.string().optional(),
			},
		},
		({ query, locale, limit }) => safe(async () => {
			const found = searchVerses(query, locale).slice(0, limit).flatMap((item) => {
				if (item.source.kind !== "scripture") return [];
				return [{
					n: item.n,
					book_id: item.source.bookId,
					chapter: item.source.chapter,
					verse: item.source.verse,
					title: item.source.title,
					text: item.text,
					url: item.source.url,
				}];
			});
			if (found.length === 0) {
				return result({
					coverage: "none" as const,
					attribution: SCRIPTURE_ATTRIBUTION.TTH,
					verses: found,
					response: coverageResponse(locale),
					usage_rules: "Return only the coverage response. Do not answer from memory.",
				});
			}
			return result({
				coverage: "ok" as const,
				attribution: SCRIPTURE_ATTRIBUTION.TTH,
				verses: found,
				usage_rules: "Cite the book, chapter, and verse in the title. Do not name a verse that is not in this list. Display the attribution.",
			});
		}),
	);
}
