import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AppDeps } from "../http/deps.js";
import { biblicalCalendar } from "../services/calendar.js";
import { searchCities } from "../services/cities.js";
import { sandboxEnabled } from "../services/sandbox.js";
import { result, safe } from "./result.js";

const coordinates = {
	latitude: z.number().min(-90).max(90),
	longitude: z.number().min(-180).max(180),
};

const cities = z.array(z.object({
	city: z.string(),
	country: z.string(),
	state: z.string().nullish(),
	...coordinates,
}));

const day = z.object({
	civil_date: z.string(),
	biblical: z.object({
		day: z.number().nullable(),
		month_id: z.string().nullable(),
		month_ordinal: z.number().nullable(),
		year_start_status: z.string().optional(),
	}),
	month_identity: z.unknown(),
	rabbinic: z.object({ day: z.number(), month_id: z.string(), year: z.number() }),
	events: z.array(z.string()),
	counted_events: z.array(z.unknown()),
	month_status: z.string(),
	year_start_status: z.string(),
	confirmation_id: z.string().nullable(),
	sunset_at: z.string(),
	observation: z.unknown(),
});

export function registerCalendar(server: McpServer, { db, config, env, http }: AppDeps) {
	server.registerTool(
		"get_calendar",
		{
			title: "Biblical calendar",
			description:
				"Get today's biblical date or upcoming days for a location. Do not state a date as certain while month_status is advisory. Treat any status other than confirmed as provisional.",
			annotations: { readOnlyHint: true },
			inputSchema: {
				mode: z.enum(["today", "upcoming"]),
				days: z.number().int().min(1).max(60).default(14).describe("Upcoming mode only"),
				...coordinates,
				timezone: z.string().min(1).max(100).describe("IANA time zone"),
				instant: z.string().datetime({ offset: true }).optional(),
			},
			outputSchema: {
				schema_version: z.literal(1),
				days: z.array(day),
				year_start_status: z.string(),
				next_sunset_at: z.string(),
				timezone: z.string(),
				generated_at: z.string(),
				source: z.unknown(),
			},
		},
		async ({ mode, days, instant, ...location }) =>
			safe(async () => {
				const calendar = await biblicalCalendar(
					db,
					{
						...location,
						instant: instant ?? new Date().toISOString(),
						count: mode === "today" ? 1 : days,
						refreshSource: false,
					},
					{ env },
				);
				return result(calendar);
			}),
	);

	server.registerTool(
		"search_locations",
		{
			title: "Search locations",
			description: "Find city coordinates for get_calendar by city name.",
			annotations: { readOnlyHint: true },
			inputSchema: { q: z.string().trim().min(2).max(100) },
			outputSchema: { cities },
		},
		async ({ q }) =>
			safe(async () => {
				const matches = await searchCities(q, {
					secret: config.encryptionDeterministicKey,
					sandbox: sandboxEnabled(env, env.NODE_ENV ?? "development"),
					env,
					http,
					sign: false,
				});
				return result({ cities: cities.parse(matches) });
			}),
	);
}
