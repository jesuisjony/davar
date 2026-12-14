import type { z } from "zod";
import type { AppDeps } from "../http/deps.js";
import type { result } from "./result.js";
import { knowledgeIndex } from "../services/knowledge/index.js";
import { registerCalendar } from "./calendar.js";
import { registerKnowledge } from "./knowledge.js";
import { registerScripture } from "./scripture.js";
import { registerVerseSearch } from "./verses.js";

export interface ToolRegistry {
	registerTool<Input extends z.ZodRawShape>(
		name: string,
		config: {
			title: string;
			description: string;
			annotations: { readOnlyHint: true };
			inputSchema: Input;
			outputSchema: z.ZodRawShape;
		},
		run: (args: z.output<z.ZodObject<Input>>) => Promise<ReturnType<typeof result>>,
	): void;
}

export function registerTools(server: ToolRegistry, deps: AppDeps) {
	registerKnowledge(server, () => knowledgeIndex(deps.db, deps.config.knowledgeIndexDir));
	registerCalendar(server, deps);
	registerScripture(server, deps.loadBook);
	registerVerseSearch(server);
}
