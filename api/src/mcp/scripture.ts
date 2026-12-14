import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { type LoadBook, scripture, scriptureRequest } from "../services/scripture.js";
import { result, safe } from "./result.js";

export function registerScripture(server: McpServer, loadBook?: LoadBook) {
	server.registerTool(
		"get_scripture",
		{
			title: "Read scripture",
			description:
				"Read a chapter, one verse, or an inclusive verse to end_verse range in TTH (Spanish) or TS2009 (English, up to 100 verses). Always display the attribution.",
			annotations: { readOnlyHint: true },
			inputSchema: scriptureRequest.shape,
			outputSchema: {
				...scriptureRequest.shape,
				attribution: z.string(),
				verses: z.array(z.object({ verse: z.number().int(), text: z.string() })),
				truncated: z.boolean(),
			},
		},
		(args) => safe(async () => result(await scripture(args, loadBook))),
	);
}
