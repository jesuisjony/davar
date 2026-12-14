import { DomainError } from "../lib/errors.js";
import type { Hono } from "hono";
import { html } from "hono/html";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { registerTools } from "../mcp/tools.js";
import type { AppDeps, AppVariables } from "./deps.js";

function jsonContent(schema: z.ZodTypeAny) {
	const { $schema, ...definition } = zodToJsonSchema(schema, { $refStrategy: "none" });
	return { "application/json": { schema: definition } };
}

export function mountTools(app: Hono<{ Variables: AppVariables }>, deps: AppDeps) {
	const paths: Record<string, unknown> = {};
	const sections: ReturnType<typeof html>[] = [];

	registerTools({
		registerTool(name, config, run) {
			const path = `/api/v1/tools/${name}`;
			const input = z.object(config.inputSchema);
			const output = z.object(config.outputSchema);
			const { title, description } = config;
			const request = jsonContent(input);
			const response = jsonContent(output);
			paths[path] = {
				post: {
					operationId: name, summary: title, description,
					requestBody: { required: true, content: request },
					responses: {
						200: { description: title, content: response },
						400: { description: "Invalid JSON or arguments" },
						404: { description: "Source not found" },
						413: { description: "Request exceeds 64 KiB" },
						422: { description: "Invalid request parameters" },
						429: { description: "Too many requests" },
						503: { description: "Tool unavailable" },
					},
				},
			};
			sections.push(html`<section><h2>${title}</h2><code>POST ${path}</code><p>${description}</p>
				<details><summary>Request schema</summary><pre>${JSON.stringify(request["application/json"].schema, null, 2)}</pre></details>
				<details><summary>Response schema</summary><pre>${JSON.stringify(response["application/json"].schema, null, 2)}</pre></details></section>`);

			app.post(path, async (c) => {
				const args = input.safeParse(await c.req.json().catch(() => null));
				if (!args.success) return c.json({ error: { code: "invalid_arguments", details: args.error.issues } }, 400);
				try {
					const data = await run(args.data);
					return c.json(output.parse(data.structuredContent));
				} catch (error) {
					if (error instanceof DomainError) throw error;
					return c.json({ error: { code: "tool_unavailable" } }, 503);
				}
			});
		},
	}, deps);

	app.get("/openapi.json", (c) => c.json({
		openapi: "3.1.0",
		info: { title: "Davar read-only API", version: "1.0.0" },
		paths,
	}));
	app.get("/api/docs", (c) => c.html(html`<!doctype html>
		<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
		<title>Davar read-only API</title>
		<style>body{max-width:48rem;margin:auto;padding:2rem;font:1rem/1.6 system-ui}pre{overflow:auto}summary{cursor:pointer}code{overflow-wrap:anywhere}</style></head>
		<body><main><h1>Davar read-only API</h1><a href="/openapi.json">OpenAPI 3.1 specification</a>
		<p>Send JSON with Content-Type application/json. No API key is required. Preserve attributions when displaying results.</p>
		<p>For example, POST <code>{"q":"Jerusalem"}</code> to <code>/api/v1/tools/search_locations</code> to find coordinates.</p>
		${sections}</main></body></html>`));
}
