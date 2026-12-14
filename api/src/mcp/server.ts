import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import type { AppDeps } from "../http/deps.js";
import { answerSystem, ANSWER_LOCALES, classifyQuestion, COMMENTARY_INSTRUCTIONS } from "../services/commentaryText.js";
import { registerTools } from "./tools.js";

export async function handleMcp(request: Request, deps: AppDeps, parsedBody: unknown) {
	const server = new McpServer({ name: "davar", version: "1.0.0" }, { instructions: COMMENTARY_INSTRUCTIONS });
	registerTools({ registerTool(name, config, run) {
		server.registerTool<z.ZodRawShape, z.ZodRawShape>(name, config, (args: unknown) => run(z.object(config.inputSchema).parse(args)));
	} }, deps);
	server.registerPrompt("davar_commentary", {
		title: "Davar commentary",
		argsSchema: { question: z.string().min(1), locale: z.enum(ANSWER_LOCALES), reference: z.string().optional() },
	}, ({ question, locale, reference }) => ({
		messages: [{
			role: "user",
			content: { type: "text", text: [answerSystem(classifyQuestion(question), locale), reference, question].filter(Boolean).join("\n\n") },
		}],
	}));
	server.registerResource("grounding-rules", "davar://grounding-rules", { mimeType: "text/plain" }, (uri) => ({
		contents: [{ uri: uri.href, text: COMMENTARY_INSTRUCTIONS }],
	}));
	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true,
	});
	await server.connect(transport);
	try {
		return await transport.handleRequest(request, { parsedBody });
	} finally {
		await server.close();
	}
}
