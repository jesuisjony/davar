import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { sql } from "drizzle-orm";
import { testDb, truncateAll } from "./helper.js";
import { articleImport } from "../src/services/imports.js";
import { buildShaulArticles, shaulRevision } from "../src/services/knowledge/corpus.js";

const KEYS = {
	primaryKey: "test-primary-key-for-davar-server-only-0001",
	deterministicKey: "test-deterministic-key-davar-only-0001",
};

const TREE: Record<string, string> = {
	"content/tanaj/_folder.md": "---\ntitle: Folder\n---\nFolder note.\n",
	"content/tanaj/genesis_1_light.md":
		"---\ntitle: Synthetic light\nreferences:\n  - \"#juan_1_1\"\n  - \"#bereshit_1_3\"\n  - \"#juan_1_1\"\n---\nSynthetic body one.\n",
	"content/besorah/john 1 & café.md": "---\ntitle: Synthetic word\nreferences: \"#daniel_7_13\"\n---\nSynthetic body two.\n",
	"content/temas/no_references.md": "---\ntitle: Synthetic theme\ntags: [theme]\n---\nSynthetic body three.\n",
	"content/temas/draft.md": "---\ntitle: Draft\ndraft: true\n---\nDraft body.\n",
	"content/temas/guide.md": "---\ntitle: Guide\ntags: [guia, agente]\n---\nGuide body.\n",
	"content/temas/local.md": "---\ntitle: Local\nsources:\n  - /Users/someone/notes.txt\n---\nLocal body.\n",
	"content/temas/citation.md": "---\ntitle: Cited\n---\nSee private/transcripts/ericdejes/clip.md.\n",
	"content/tanaj/private/hidden.md": "---\ntitle: Hidden\n---\nHidden body.\n",
	"content/temas/templates/template.md": "---\ntitle: Template\n---\nTemplate body.\n",
	"content/besorah/.obsidian/workspace.md": "---\ntitle: Workspace\n---\nWorkspace body.\n",
	"content/templates/note.md": "---\ntitle: Root template\n---\nTemplate body.\n",
	"private/transcripts/ericdejes/clip.md": "---\ntitle: Transcript\n---\n[00:00:01] Transcript line.\n",
};

let root: string;

beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), "davar-shaul-articles-"));
	for (const [path, text] of Object.entries(TREE)) {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), text);
	}
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

beforeEach(truncateAll);

describe("shaul articles payload", () => {
	test("keeps only public article notes and maps verified references", async () => {
		const payload = await buildShaulArticles(root, "fixture-rev");
		expect(payload.schema_version).toBe(1);
		expect(payload.source_revision).toBe("fixture-rev");
		expect(payload.articles).toEqual([
			{
				source_id: "shaul:content/tanaj/genesis_1_light",
				title: "Synthetic light",
				locale: "es",
				body: "Synthetic body one.\n",
				source_url: "https://shaul.vercel.app/tanaj/genesis_1_light",
				attribution: "Shaul — original public study note",
				publication_state: "published",
				references: [{ system_id: "davar-v1", book_id: "john", kind: "verse", chapter: 1, verse: 1 }],
				permissions: { public_display: true, ai_grounding: true },
			},
			{
				source_id: "shaul:content/besorah/john 1 & café",
				title: "Synthetic word",
				locale: "es",
				body: "Synthetic body two.\n",
				source_url: "https://shaul.vercel.app/besorah/john-1--and--caf%C3%A9",
				attribution: "Shaul — original public study note",
				publication_state: "published",
				references: [{ system_id: "davar-v1", book_id: "daniel", kind: "verse", chapter: 7, verse: 13 }],
				permissions: { public_display: true, ai_grounding: true },
			},
			{
				source_id: "shaul:content/temas/no_references",
				title: "Synthetic theme",
				locale: "es",
				body: "Synthetic body three.\n",
				source_url: "https://shaul.vercel.app/temas/no_references",
				attribution: "Shaul — original public study note",
				publication_state: "published",
				references: [],
				permissions: { public_display: true, ai_grounding: true },
			},
		]);
	});

	test("passes a dry-run article import without writing rows", async () => {
		const db = testDb().db;
		const payload = await buildShaulArticles(root, "fixture-rev");
		const report = await articleImport(db, payload, KEYS);
		expect(report).toEqual({ dry_run: true, revision: "fixture-rev", articles: 3 });
		const rows = await db.execute(sql`SELECT count(*)::int AS count FROM articles`);
		expect(rows[0]).toEqual({ count: 0 });
	});

	test("reads the revision from a clean checkout and refuses a dirty one", () => {
		const checkout = mkdtempSync(join(tmpdir(), "davar-shaul-revision-"));
		const git = (...args: string[]) =>
			Bun.spawnSync(["git", "-C", checkout, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.test", "-c", "commit.gpgsign=false", ...args])
				.stdout.toString()
				.trim();
		writeFileSync(join(checkout, "note.md"), "---\ntitle: Note\n---\nBody.\n");
		git("init", "-q");
		git("add", "-A");
		git("commit", "-q", "-m", "fixture");
		expect(shaulRevision(checkout)).toMatch(/^[0-9a-f]{40}$/);
		expect(shaulRevision(checkout)).toBe(git("rev-parse", "HEAD"));
		writeFileSync(join(checkout, "new.md"), "---\ntitle: New\n---\nBody.\n");
		expect(() => shaulRevision(checkout)).toThrow();
		rmSync(checkout, { recursive: true, force: true });
	});
});
