import { join } from "node:path";
import { COMMENTARY_INSTRUCTIONS, REWRITE_GUIDANCE } from "../services/commentaryText.js";

export const skillPath = join(import.meta.dir, "../../../plugins/davar/skills/davar-commentary/SKILL.md");

export const commentarySkill = `---
name: davar-commentary
description: Answer Bible questions from Davar study notes and timestamped lessons using the Davar MCP server.
---

# Davar commentary

Connect to Davar using the instructions at https://davar.bible/connect.

## Find evidence

Pass the reader's locale (en, es or he) to search_knowledge. Use query and related_queries for four to seven short searches. Include the book and chapter in reference when known. For a factual question about the biblical text (who did what, or where someone was from), call search_verses and cite only the book, chapter, and verse it returns. Use get_scripture when the reference is already known. For follow-ups, resolve pronouns from the conversation before searching again.

${REWRITE_GUIDANCE}

## Answer from the sources

${COMMENTARY_INSTRUCTIONS}

Use get_source to inspect a cited article section or video moment. Keep the original evidence numbers and link them to the cited URLs. Distinguish the host's interpretation from the source. Davar does not verify the host's answer.
`;

if (import.meta.main) await Bun.write(skillPath, commentarySkill);
