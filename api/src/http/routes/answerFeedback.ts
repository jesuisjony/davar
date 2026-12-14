import { and, desc, eq, gt, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Hono } from "hono";
import { z } from "zod";
import { answerFeedback, conversations, messages } from "../../db/schema.js";
import { decryptionKeys } from "../../lib/config.js";
import { sha256Hex, timingSafeEqualHex } from "../../lib/crypto.js";
import { DomainError } from "../../lib/errors.js";
import { ANSWER_LOCALES } from "../../services/commentaryText.js";
import { dec, decJson, enc } from "../../services/fields.js";
import { requireFlag } from "../../services/flags.js";
import { checkRateLimit } from "../../services/rateLimit.js";
import { bearerToken, requireUser } from "../auth.js";
import type { AppVariables } from "../deps.js";
import { parseBody, parseQuery } from "../validation.js";

const feedbackSchema = z.object({
	message_id: z.string().uuid(),
	rating: z.enum(["up", "down"]).nullish(),
	text: z.string().max(2000).trim().optional(),
	locale: z.enum(ANSWER_LOCALES),
	platform: z.enum(["web", "ios", "android"]),
	app_version: z.string().trim().min(1).max(100),
	prompt_version: z.string().max(100).nullish(),
}).refine((body) => body.rating || body.text);

const exportSchema = z.object({
	since: z.string().regex(/^\d+$/).refine((value) => Number(value) <= 2147483647).optional(),
});

export const answerFeedbackRoutes = new Hono<{ Variables: AppVariables }>();

answerFeedbackRoutes.post("/answer-feedback", async (c) => {
	const { db, config, env, http, flags } = c.get("deps");
	const user = await requireUser(db, config, c);
	await requireFlag("commentary", user.id, { env, http, flags });
	await checkRateLimit(db, `answer-feedback/${user.id}`, 10);
	const body = parseBody(feedbackSchema, await c.req.json().catch(() => null));
	const question = alias(messages, "question");
	const [exchange] = await db
		.select({
			question: question.content,
			answer: messages.content,
			sources: messages.citations,
			promptVersion: sql<string | null>`${messages.generation}->>'prompt_version'`,
		})
		.from(messages)
		.innerJoin(conversations, eq(messages.conversationId, conversations.id))
		.innerJoin(question, and(
			eq(question.conversationId, messages.conversationId),
			eq(question.role, "user"),
			sql`(${question.createdAt}, ${question.id}) < (${messages.createdAt}, ${messages.id})`,
		))
		.where(and(
			eq(conversations.userId, user.id),
			eq(messages.id, body.message_id),
			eq(messages.role, "assistant"),
			eq(messages.state, "complete"),
		))
		.orderBy(desc(question.createdAt), desc(question.id))
		.limit(1);
	if (!exchange) throw new DomainError("not_found", 404);

	const text = await enc(body.text ?? "", config.encryptionPrimaryKey);
	await db.transaction(async (tx) => {
		await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('answer_feedback_cursor'))`);
		await tx.insert(answerFeedback).values({
			...exchange,
			userId: user.id,
			messageId: body.message_id,
			rating: body.rating,
			text,
			locale: body.locale,
			platform: body.platform,
			appVersion: body.app_version,
			promptVersion: exchange.promptVersion ?? body.prompt_version,
		});
	});
	return c.json({ ok: true }, 201);
});

answerFeedbackRoutes.get("/answer-feedback/export", async (c) => {
	const { db, config, env } = c.get("deps");
	const expected = env.FEEDBACK_EXPORT_TOKEN;
	const provided = bearerToken(c);
	if (!expected?.trim() || !provided || !timingSafeEqualHex(await sha256Hex(expected), await sha256Hex(provided))) {
		throw new DomainError("authentication_required", 401);
	}
	const since = Number(parseQuery(exportSchema, c.req.query()).since ?? 0);
	const rows = await db.select().from(answerFeedback)
		.where(gt(answerFeedback.id, since))
		.orderBy(answerFeedback.id)
		.limit(100);
	const keys = decryptionKeys(config);
	const feedback = await Promise.all(rows.map(async (row) => ({
		id: row.id,
		user_id: row.userId,
		message_id: row.messageId,
		rating: row.rating,
		text: await dec(row.text, keys),
		locale: row.locale,
		platform: row.platform,
		app_version: row.appVersion,
		prompt_version: row.promptVersion,
		question: await dec(row.question, keys),
		answer: await dec(row.answer, keys),
		sources: await decJson(row.sources, keys, []),
		created_at: row.createdAt,
	})));
	return c.json({ feedback, next_cursor: rows.at(-1)?.id ?? since });
});
