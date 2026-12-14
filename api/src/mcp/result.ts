import { DomainError } from "../lib/errors.js";

export function result<T extends Record<string, unknown>>(structuredContent: T) {
	return {
		structuredContent,
		content: [{ type: "text" as const, text: JSON.stringify(structuredContent) }],
	};
}

export async function safe<T>(run: () => Promise<T>) {
	try {
		return await run();
	} catch (error) {
		if (error instanceof DomainError) throw error;
		throw new Error("tool_unavailable");
	}
}
