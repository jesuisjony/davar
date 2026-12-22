import { Database } from "bun:sqlite";
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseOrTx } from "../../db/client.js";
import type { CommentaryReference } from "../context.js";
import { SPANISH_BOOK_NAMES } from "../books.js";
import {
	activeCorpus,
	ARTICLE_ATTRIBUTION,
	CHANNELS,
	corpusDocuments,
	type ArticleSourceId,
	type Channel,
	type CorpusDigest,
	type CorpusSnapshot,
	type KnowledgeDocument,
	type TranscriptSourceId,
	type WritingSourceId,
} from "./corpus.js";
import { namedChapters, speakerBooks, unnumberedBooks } from "../verseSearch.js";
import { definitionRoots, ftsQuery, lexicalDefinition, requestedName } from "./query.js";

export const INDEX_FORMAT = 5;

export const RETRIEVAL = {
	columnWeights: { title: 6, heading: 3, tags: 4, text: 1 },
	articleWindow: { words: 350, overlap: 60 },
	minArticleWords: 60,
	transcriptWindow: { words: 300, overlap: 50 },
	boost: { article: 1.6, writing: 1.3, transcript: 1 },
	repeatHitBonus: 0.3,
	perQueryLimit: 60,
	perSource: 2,
	passages: 8,
	cardRanks: 3,
	leadingArticleLimit: 3,
	passagesAfterCards: 6,
	card: { thesisWords: 140, conclusionWords: 110, pendingWords: 60 },
} as const;

export type SourceRef =
	| {
			kind: "article";
			sourceId: ArticleSourceId;
			title: string;
			url: string;
			attribution: string;
			section: string | null;
	  }
	| {
			kind: "writing";
			sourceId: WritingSourceId;
			title: string;
			url: string;
			attribution: string;
			section: string;
	  }
	| {
			kind: "transcript";
			sourceId: TranscriptSourceId;
			title: string;
			url: string;
			attribution: string;
			channel: Channel;
			startSeconds: number;
	  }
	| {
			kind: "scripture";
			sourceId: string;
			title: string;
			url: string;
			attribution: string;
			bookId: string;
			chapter: number;
			verse: number;
	  };

export interface Passage {
	source: SourceRef;
	text: string;
}

export interface EvidenceItem extends Passage {
	n: number;
	role: "card" | "passage";
	thesisMatched?: boolean;
	footnotes?: string;
}

export interface EvidenceRequest {
	question: string;
	queries: readonly string[];
	reference: CommentaryReference | null;
}

export interface KnowledgeIndex {
	readonly digest: CorpusDigest;
	readonly revision: string;
	passages(queries: readonly string[]): Passage[];
	evidence(request: EvidenceRequest): EvidenceItem[];
	source(sourceId: string, section?: string, startSeconds?: number): Passage | null;
}

const SCHEMA = `
CREATE TABLE sources(source_id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL, attribution TEXT NOT NULL, channel TEXT, thesis TEXT, conclusion TEXT, pending TEXT);
CREATE TABLE chunks(id INTEGER PRIMARY KEY, source_id TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, heading TEXT NOT NULL, tags TEXT NOT NULL, text TEXT NOT NULL, section TEXT, start_seconds INTEGER, midpoint_seconds INTEGER);
CREATE INDEX chunks_source ON chunks(source_id, start_seconds);
CREATE VIRTUAL TABLE fts USING fts5(title, heading, tags, text, content='chunks', content_rowid='id', tokenize="unicode61 remove_diacritics 2");
`;

function* windows(words: Iterable<string>, size: number, overlap: number): Generator<[number, string]> {
	let start = 0;
	let buffer: string[] = [];
	for (const word of words) {
		if (buffer.length === size) {
			const boundary = size - overlap;
			const bookContext = /^\D*\d+:\d+/.test(buffer[boundary]!) ? 4 : 0;
			const next = boundary - bookContext;
			yield [start, buffer.slice(0, next + overlap).join(" ")];
			start += next;
			buffer = buffer.slice(next);
		}
		buffer.push(word);
	}
	if (buffer.length) yield [start, buffer.join(" ")];
}

function markdownSection(body: string, heading: RegExp): string {
	const lines = body.split("\n");
	const start = lines.findIndex((line) => heading.test(line));
	if (start < 0) return "";
	const end = lines.findIndex((line, i) => i > start && /^#{1,2} /.test(line));
	return lines
		.slice(start + 1, end < 0 ? undefined : end)
		.join("\n")
		.replace(/\s+/g, " ")
		.trim();
}

function clip(text: string, words: number): string {
	return text.split(" ").slice(0, words).join(" ");
}

function writeIndex(db: Database, documents: readonly KnowledgeDocument[]): void {
	const source = db.prepare(
		"INSERT INTO sources(source_id, kind, title, url, attribution, channel, thesis, conclusion, pending) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
	);
	const chunk = db.prepare(
		"INSERT INTO chunks(source_id, kind, title, heading, tags, text, section, start_seconds, midpoint_seconds) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
	);
	const ordered = [...documents].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
	for (const document of ordered) {
		if (document.kind === "writing") {
			const { sourceId, kind, title, url, attribution, body } = document;
			source.run(sourceId, kind, title, url, attribution, null, null, null, null);
			const { words, overlap } = RETRIEVAL.articleWindow;
			const tokens = body.matchAll(/\S+/g).map((match) => match[0]);
			let section = 0;
			for (const [, text] of windows(tokens, words, overlap)) {
				chunk.run(sourceId, kind, title, title, "", text, `§ ${++section}`, null, null);
			}
			continue;
		}
		if (document.kind === "article") {
			const { card, minArticleWords } = RETRIEVAL;
			if (document.body.trim().split(/\s+/, minArticleWords).length < minArticleWords) continue;
			const thesis = markdownSection(document.body, /^# Tesis/);
			const conclusion = markdownSection(document.body, /^## Conclusión/);
			if (!thesis) continue;
			source.run(
				document.sourceId,
				"article",
				document.title,
				document.url,
				ARTICLE_ATTRIBUTION,
				null,
				clip(thesis, card.thesisWords),
				clip(conclusion, card.conclusionWords),
				clip(markdownSection(document.body, /^## Pendiente de verificar/), card.pendingWords),
			);
			const tags = document.tags.join(" ");
			for (const section of document.body.split(/\n(?=## )/)) {
				const heading = section.match(/^##\s+(.*)/)?.[1] ?? "";
				if (/^(Pendiente de verificar|Ver también|Créditos|Conexiones principales|Mapa de la enseñanza|Mapa de relación)(?:\s|$)/i.test(heading)) continue;
				const { words, overlap } = RETRIEVAL.articleWindow;
				for (const [, text] of windows(section.split(/\s+/).filter(Boolean), words, overlap)) {
					chunk.run(document.sourceId, "article", document.title, heading, tags, text, heading || null, null, null);
				}
			}
			continue;
		}
		source.run(document.sourceId, "transcript", document.title, document.url, CHANNELS[document.channel].attribution, document.channel, null, null, null);
		const words: string[] = [];
		const seconds: number[] = [];
		for (const line of document.body.split("\n")) {
			const match = line.match(/^\[(\d\d):(\d\d):(\d\d)\]\s*(.*)$/);
			if (!match) continue;
			const at = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
			for (const word of match[4]!.split(/\s+/).filter(Boolean)) {
				words.push(word);
				seconds.push(at);
			}
		}
		const { words: size, overlap } = RETRIEVAL.transcriptWindow;
		const midpoint = words.length <= size ? seconds[Math.floor(words.length / 2)] : null;
		for (const [start, text] of windows(words, size, overlap)) {
			chunk.run(document.sourceId, "transcript", document.title, document.channel, "", text, null, seconds[start] ?? 0, midpoint ?? null);
		}
	}
}

function buildIndexFile(documents: readonly KnowledgeDocument[], file: string): void {
	const partial = `${file}.${process.pid}-${crypto.randomUUID()}.partial`;
	try {
		const db = new Database(partial, { create: true });
		try {
			db.exec(SCHEMA);
			db.transaction(() => writeIndex(db, documents))();
			db.exec("INSERT INTO fts(fts) VALUES('rebuild')");
		} finally {
			db.close();
		}
		renameSync(partial, file);
	} catch (error) {
		rmSync(partial, { force: true });
		throw error;
	}
}

function referenceQuery(reference: CommentaryReference | null): string | null {
	if (!reference?.book_id || !reference.chapter) return null;
	const name = SPANISH_BOOK_NAMES.get(reference.book_id);
	return name ? `"${name} ${reference.chapter}"` : null;
}

interface ChunkRow {
	source_id: string;
	kind: KnowledgeDocument["kind"];
	attribution: string;
	title: string;
	url: string;
	channel: Channel | null;
	text: string;
	section: string | null;
	start_seconds: number | null;
}

function sourceRef(row: ChunkRow): SourceRef {
	if (row.kind === "writing") {
		return {
			kind: "writing",
			sourceId: row.source_id as WritingSourceId,
			title: row.title,
			url: row.url,
			attribution: row.attribution,
			section: row.section!,
		};
	}
	if (row.kind === "article") {
		return {
			kind: "article",
			sourceId: row.source_id as ArticleSourceId,
			title: row.title,
			url: row.url,
			attribution: row.attribution,
			section: row.section,
		};
	}
	const channel = row.channel as Channel;
	const startSeconds = row.start_seconds ?? 0;
	return {
		kind: "transcript",
		sourceId: row.source_id as TranscriptSourceId,
		title: row.title,
		url: `${row.url}&t=${startSeconds}s`,
		attribution: row.attribution,
		channel,
		startSeconds,
	};
}

function openIndex(file: string, digest: CorpusDigest, revision: string): KnowledgeIndex {
	const db = new Database(file, { readonly: true });
	const { title, heading, tags, text } = RETRIEVAL.columnWeights;
	const search = db.query<{ id: number; source_id: string; kind: KnowledgeDocument["kind"]; score: number }, [string]>(
		`SELECT c.id, c.source_id, c.kind, bm25(fts, ${title}, ${heading}, ${tags}, ${text}) AS score
		 FROM fts JOIN chunks c ON c.id = fts.rowid WHERE fts MATCH ? ORDER BY score LIMIT ${RETRIEVAL.perQueryLimit}`,
	);
	const chunk = db.query<ChunkRow, [number]>(
		`SELECT c.source_id, c.kind, s.title, s.url, s.attribution, s.channel, c.text, c.section, c.start_seconds
		 FROM chunks c JOIN sources s ON s.source_id = c.source_id WHERE c.id = ?`,
	);
	const card = db.query<{ source_id: ArticleSourceId; title: string; url: string; thesis: string; conclusion: string; pending: string }, [string]>(
		"SELECT source_id, title, url, thesis, conclusion, pending FROM sources WHERE source_id = ? AND kind = 'article'",
	);

	const canonical = db.query<{ id: number; source_id: string }, [string, string]>(
		`SELECT coalesce(min(id) FILTER (WHERE source_id GLOB 'shaul:content/temas/*' AND section = 'Hoja léxica'), min(id)) AS id,
		 source_id FROM chunks WHERE kind = 'article'
		 AND (source_id GLOB ? OR source_id GLOB ?) GROUP BY source_id ORDER BY length(source_id), source_id LIMIT ${RETRIEVAL.cardRanks}`,
	);

	const articleText = db.query<{ text: string }, [string]>("SELECT text FROM chunks WHERE source_id = ? ORDER BY id");

	const ranges = db.query<{ source_id: string; title: string }, []>("SELECT source_id, title FROM sources WHERE kind = 'article' AND title GLOB '*[0-9][-–][0-9]*'").all().flatMap(({ source_id, title }) => {
		const match = source_id.match(/\/([^/]+)_(\d+)_(\d+)(?:_|$)/);
		if (!match || !title.replaceAll("–", "-").includes(`${match[2]}-${match[3]}`)) return [];
		return [{ book: match[1], first: Number(match[2]), last: Number(match[3]), source_id }];
	});

	function chapterNotes(question: string, queries: readonly string[]) {
		const slug = ({ book, chapter }: { book: string; chapter: number }) => `shaul:content/*/${book}_${chapter}`;
		const slugs = new Set<string>();
		function addChapter(ref: { book: string; chapter: number }) {
			slugs.add(slug(ref));
			for (const range of ranges) {
				if (range.book === ref.book && range.first < ref.chapter && ref.chapter <= range.last) slugs.add(range.source_id);
			}
		}
		for (const ref of namedChapters(question)) addChapter(ref);
		const remaining = unnumberedBooks(question);
		if (remaining.size) {
			const counts = new Map<string, Map<number, number>>();
			for (const key of [...slugs].slice(0, RETRIEVAL.cardRanks)) {
				const note = canonical.get(key, key + "_*");
				if (!note) continue;
				for (const { text } of articleText.all(note.source_id)) {
					for (const { book, chapter } of namedChapters(text)) {
						if (!remaining.has(book)) continue;
						const chapters = counts.get(book) ?? new Map<number, number>();
						chapters.set(chapter, (chapters.get(chapter) ?? 0) + 1);
						counts.set(book, chapters);
					}
				}
			}
			for (const [book, chapters] of counts) {
				const [chapter] = [...chapters].sort((a, b) => b[1] - a[1])[0]!;
				slugs.add(slug({ book, chapter }));
			}
		}
		for (const ref of namedChapters(queries.slice(1).join("\n"))) addChapter(ref);
		return slugs;
	}

	function passages(queries: readonly string[]): Passage[] {
		const best = new Map<number, { id: number; sourceId: string; kind: KnowledgeDocument["kind"]; score: number }>();
		const question = queries[0] ?? "";
		const parts = question.split(/\s+(?:y|and)\s+/i, RETRIEVAL.cardRanks);
		const priority = new Set<number>();
		const slugs = chapterNotes(question, queries);
		for (const term of definitionRoots(parts[0]!)) {
			slugs.add(`shaul:content/temas/${term}`).add(`shaul:content/*/${term}_1`);
		}
		const groups = [...slugs].slice(0, RETRIEVAL.passages).map((slug) => canonical.all(slug, slug + "_*"));
		for (let rank = 0; rank < RETRIEVAL.cardRanks; rank++) {
			for (const group of groups) {
				const row = group[rank];
				if (!row || priority.size >= RETRIEVAL.cardRanks) continue;
				priority.add(row.id);
				best.set(row.id, { id: row.id, sourceId: row.source_id, kind: "article", score: 0 });
			}
		}
		const references = namedChapters(question).map(({ book, chapter }) => `"${book.replaceAll("_", " ")} ${chapter}"`);
		const focuses = new Set<string>();
		const gloss = question.match(/(\p{L}+)\s+\((\p{L}+)\)/u);
		if (gloss) {
			const definition = search.all(`title: "${gloss[1]}" AND text: "${gloss[2]}"`).find((hit) => hit.kind === "article");
			if (definition) {
				const words = chunk.get(definition.id)!.text.match(new RegExp(`${gloss[1]}:\\s+(\\p{L}+)\\s+(\\p{L}+)`, "iu"));
				if (words) {
					focuses.add(`text: ("${gloss[1]}" AND "${gloss[2]}")`);
					focuses.add(`text: ("${gloss[2]}" AND "${words[1]}" AND "${words[2]}" NOT "${gloss[1]}")`);
				}
			}
		}
		const name = requestedName(question);
		if (name) {
			const row = search.all(`heading: "hoja lexica" AND text: "${name}"`)
				.find((hit) => lexicalDefinition(chunk.get(hit.id)!.text, name));
			if (row) {
				priority.add(row.id);
				best.set(row.id, { id: row.id, sourceId: row.source_id, kind: row.kind, score: row.score });
			}
		}
		if (references.length > 1) focuses.add(`text: (${references.join(" AND ")})`);
		for (const reference of references) focuses.add(reference);
		if (parts.length > 1) for (const part of parts) focuses.add(ftsQuery(part));
		for (const match of new Set([...focuses, ...queries.map(ftsQuery)])) {
			if (!match) continue;
			const hits = search.all(match);
			if (focuses.has(match)) {
				const article = hits.find((row) => row.kind === "article");
				if (article) priority.add(article.id);
			}
			for (const row of hits) {
				const score = row.score * RETRIEVAL.boost[row.kind];
				const previous = best.get(row.id);
				best.set(row.id, {
					id: row.id,
					sourceId: row.source_id,
					kind: row.kind,
					score: Math.min(previous?.score ?? 0, score) + (previous ? score * RETRIEVAL.repeatHitBonus : 0),
				});
			}
		}
		const perSource = new Map<string, number>();
		const out: Passage[] = [];
		const ranked = [...best.values()].sort((a, b) => a.score - b.score);
		const [first, second] = ranked;
		const leader = first?.kind === "article" && first.sourceId === second?.sourceId ? first.sourceId : null;
		if (first && leader) {
			const neighbor = ranked.findIndex((hit) => hit.sourceId === leader && hit.id === first.id + 1);
			if (neighbor > 2) ranked.splice(2, 0, ...ranked.splice(neighbor, 1));
		}
		const speakers = speakerBooks(question);
		const preferred = [...priority].map((id) => best.get(id)!);
		for (const hit of [...preferred, ...ranked.filter(({ id }) => !priority.has(id))]) {
			const chapterBook = hit.sourceId.match(/^shaul:content\/(?:tanaj|besorah)\/(.+?)_\d/)?.[1];
			if (chapterBook && speakers.has(chapterBook)) continue;
			const taken = perSource.get(hit.sourceId) ?? 0;
			if (taken >= (hit.sourceId === leader ? RETRIEVAL.leadingArticleLimit : RETRIEVAL.perSource)) continue;
			perSource.set(hit.sourceId, taken + 1);
			const row = chunk.get(hit.id)!;
			out.push({ source: sourceRef(row), text: row.text });
			if (out.length >= RETRIEVAL.passages) break;
		}
		return out;
	}

	function articleCard(sourceId: string): Passage | null {
		const row = card.get(sourceId);
		if (!row) return null;
		return {
			source: { kind: "article", sourceId: row.source_id, title: row.title, url: row.url, attribution: ARTICLE_ATTRIBUTION, section: null },
			text: [
				`Tesis: ${row.thesis}`,
				...(row.conclusion ? [`Conclusión: ${row.conclusion}`] : []),
				...(row.pending ? [`Pendiente de verificar: ${row.pending}`] : []),
			].join("\n"),
		};
	}

	const sectionChunks = db.query<ChunkRow, [string, string]>(
		`SELECT c.source_id, c.kind, s.title, s.url, s.attribution, s.channel, c.text, c.section, c.start_seconds
		 FROM chunks c JOIN sources s ON s.source_id = c.source_id
		 WHERE c.source_id = ? AND c.section = ? ORDER BY c.id`,
	);
	const moment = db.query<ChunkRow & { midpoint_seconds: number | null }, [string, number]>(
		`SELECT c.source_id, c.kind, s.title, s.url, s.attribution, s.channel, c.text, c.section, c.start_seconds, c.midpoint_seconds
		 FROM chunks c JOIN sources s ON s.source_id = c.source_id
		 WHERE c.source_id = ? AND c.start_seconds <= ? ORDER BY c.start_seconds DESC LIMIT 1`,
	);

	function source(sourceId: string, section?: string, startSeconds?: number): Passage | null {
		if (sourceId.startsWith("writing:") && section === undefined) section = "§ 1";
		if (section !== undefined) {
			if (startSeconds !== undefined) return null;
			const [first, ...rest] = sectionChunks.all(sourceId, section);
			if (!first) return null;
			const tail = rest.map((row) => row.text.split(" ").slice(RETRIEVAL.articleWindow.overlap).join(" "));
			return { source: sourceRef(first), text: [first.text, ...tail].join(" ") };
		}
		if (startSeconds === undefined) return articleCard(sourceId);
		const row = moment.get(sourceId, startSeconds);
		if (!row) return null;
		if (row.midpoint_seconds === null) return { source: sourceRef(row), text: row.text };
		const words = row.text.split(" ");
		const half = Math.floor(words.length / 2);
		if (row.midpoint_seconds > row.start_seconds! && startSeconds >= row.midpoint_seconds) {
			return { source: sourceRef({ ...row, start_seconds: row.midpoint_seconds }), text: words.slice(half).join(" ") };
		}
		const text = words.slice(0, half).join(" ");
		return text ? { source: sourceRef(row), text } : null;
	}

	function evidence({ question, queries, reference }: EvidenceRequest): EvidenceItem[] {
		const extra = referenceQuery(reference);
		const ranked = passages([question, ...queries, ...(extra ? [extra] : [])]);
		const cards = new Map<string, Passage>();
		for (const { source } of ranked.slice(0, RETRIEVAL.cardRanks)) {
			if (source.kind === "article" && !cards.has(source.sourceId)) {
				cards.set(source.sourceId, articleCard(source.sourceId)!);
			}
		}
		const sections = ranked.filter(({ source, text }) => {
			const card = cards.get(source.sourceId);
			if (!card) return true;
			if (text.startsWith("# Tesis ")) return false;
			return !text.startsWith("## Conclusión ") || !card.text.split("\n").includes(text.replace(/^## Conclusión /, "Conclusión: "));
		});
		const items: EvidenceItem[] = [];
		const selected = sections.slice(0, RETRIEVAL.passagesAfterCards);
		for (const [id, card] of cards) {
			if (selected.some(({ source }) => source.sourceId === id)) continue;
			items.push({ ...card, n: items.length + 1, role: "card" });
			cards.delete(id);
		}
		for (const passage of selected) {
			const id = passage.source.sourceId;
			const card = cards.get(id);
			if (card) {
				const thesis = card.text.split("\n", 1)[0]!.replace(/^Tesis: /, "# Tesis ");
				const thesisMatched = ranked.some((hit) => hit.source.sourceId === id && hit.text === thesis);
				items.push({ ...card, n: items.length + 1, role: "card", thesisMatched });
				cards.delete(id);
			}
			items.push({ ...passage, n: items.length + 1, role: "passage" });
		}
		return items;
	}

	return { digest, revision, passages, evidence, source };
}

const RETRIEVAL_KEY = new Bun.CryptoHasher("sha256")
	.update(JSON.stringify(RETRIEVAL))
	.digest("hex")
	.slice(0, 12);

function indexFile(dir: string, digest: CorpusDigest): string {
	return join(dir, `knowledge-${digest}-f${INDEX_FORMAT}-${RETRIEVAL_KEY}.sqlite`);
}

export function indexFromDocuments(snapshot: CorpusSnapshot, dir: string, revision: string): KnowledgeIndex {
	mkdirSync(dir, { recursive: true });
	const file = indexFile(dir, snapshot.digest);
	if (!existsSync(file)) buildIndexFile(snapshot.documents, file);
	return openIndex(file, snapshot.digest, revision);
}

let current: { corpusId: string; index: Promise<KnowledgeIndex> } | null = null;

export async function knowledgeIndex(db: DatabaseOrTx, dir: string): Promise<KnowledgeIndex | null> {
	const corpus = await activeCorpus(db);
	if (!corpus) return null;
	if (current?.corpusId !== corpus.id) {
		const index = (async () => {
			const file = indexFile(dir, corpus.digest);
			if (existsSync(file)) return openIndex(file, corpus.digest, corpus.revision);
			return indexFromDocuments({ digest: corpus.digest, documents: await corpusDocuments(db, corpus) }, dir, corpus.revision);
		})();
		current = { corpusId: corpus.id, index };
		index.catch(() => {
			if (current?.index === index) current = null;
		});
	}
	return current.index;
}
