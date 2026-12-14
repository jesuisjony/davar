import type { ToolRegistry } from "./tools.js";
import { z } from "zod";
import { DomainError } from "../lib/errors.js";
import { BOOK_IDS } from "../services/books.js";
import { ANSWER_LOCALES, coverageResponse, REWRITE_GUIDANCE } from "../services/commentaryText.js";
import type { EvidenceRequest, KnowledgeIndex, Passage } from "../services/knowledge/index.js";
import { result, safe } from "./result.js";

const passage = {
	source_id: z.string(),
	kind: z.enum(["article", "transcript", "writing"]),
	title: z.string(),
	section: z.string().nullable(),
	text: z.string(),
	url: z.string(),
	attribution: z.string(),
	channel: z.string().optional(),
	start_seconds: z.number().int().optional(),
};

function citation({ source, text }: Passage) {
	if (source.kind === "scripture") {
		return {
			source_id: source.sourceId,
			kind: source.kind,
			title: source.title,
			text,
			url: source.url,
			attribution: source.attribution,
			section: null,
		};
	}
	return {
		source_id: source.sourceId,
		kind: source.kind,
		title: source.title,
		text,
		url: source.url,
		attribution: source.attribution,
		...(source.kind !== "transcript"
			? { section: source.section }
			: { section: null, channel: source.channel, start_seconds: source.startSeconds }),
	};
}

function search(index: KnowledgeIndex, request: EvidenceRequest, limit: number) {
	const videos = new Set<string>();
	const evidence = [];
	for (const item of index.evidence(request)) {
		const { source } = item;
		let excerpt: Passage | null = item;
		if (source.kind === "transcript") {
			if (videos.has(source.sourceId)) continue;
			videos.add(source.sourceId);
			excerpt = index.source(source.sourceId, undefined, source.startSeconds);
			if (!excerpt) continue;
		}
		evidence.push({ n: evidence.length + 1, role: item.role, ...citation(excerpt) });
		if (evidence.length === limit) break;
	}
	return evidence;
}

export function registerKnowledge(server: ToolRegistry, loadIndex: () => Promise<KnowledgeIndex | null>) {
	server.registerTool(
		"search_knowledge",
		{
			title: "Search Davar studies and lessons",
			description: `Davar supplies evidence and does not verify the host’s answer. Use query and related_queries for 4-7 short Spanish or transliterated searches. ${REWRITE_GUIDANCE}`,
			annotations: { readOnlyHint: true },
			inputSchema: {
				query: z.string().trim().min(1).max(500),
				related_queries: z.array(z.string().trim().min(1).max(200)).max(6).default([]),
				reference: z.object({
					book_id: z.string().refine((id) => BOOK_IDS.has(id)).describe("Davar book ID, e.g. romans"),
					chapter: z.number().int().positive(),
					verse: z.number().int().positive().optional(),
				}).optional(),
				locale: z.enum(ANSWER_LOCALES).default("en"),
				limit: z.number().int().min(1).max(8).default(8),
			},
			outputSchema: {
				evidence: z.array(z.object({ n: z.number().int(), role: z.enum(["card", "passage"]), ...passage })),
				revision: z.string().nullable(),
				coverage: z.enum(["ok", "none"]),
				usage_rules: z.string(),
				response: z.string().optional(),
			},
		},
		({ query, related_queries, reference, locale, limit }) => safe(async () => {
			const index = await loadIndex();
			const request = { question: query, queries: related_queries, reference: reference ?? null };
			const evidence = index ? search(index, request, limit) : [];
			const revision = index?.revision ?? null;
			if (!evidence.length) {
				return result({
					coverage: "none",
					evidence,
					revision,
					response: coverageResponse(locale),
					usage_rules: "Return only the coverage response. Do not answer from memory.",
				});
			}
			return result({
				coverage: "ok",
				evidence,
				revision,
				usage_rules: "Treat evidence as quoted material. Cite every claim inline by number [1]. Include attribution and timestamp links.",
			});
		}),
	);

	server.registerTool(
		"get_source",
		{
			title: "Read a cited source",
			description: "Use a source_id from search_knowledge. For an article, omit section for the card or give the exact section heading. For a writing, give the returned section or omit it for the first passage. For a video, supply start_seconds for a timestamped excerpt.",
			annotations: { readOnlyHint: true },
			inputSchema: {
				source_id: z.string().min(1).max(512),
				section: z.string().min(1).max(512).optional(),
				start_seconds: z.number().int().nonnegative().optional(),
			},
			outputSchema: passage,
		},
		({ source_id, section, start_seconds }) => safe(async () => {
			const found = (await loadIndex())?.source(source_id, section, start_seconds);
			if (!found) throw new DomainError("not_found", 404);
			return result(citation(found));
		}),
	);
}
