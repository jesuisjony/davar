import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";

const mailTimeoutMs = 10_000;

export interface SentMail {
	to: string[];
	subject: string;
	body: string;
	createdAt: string;
}

export function magicLink(state: string, apiPublicUrl: string): string {
	const base = apiPublicUrl.replace(/\/$/, "");
	return `${base}/api/v1/auth/email/callback?state=${encodeURIComponent(state)}`;
}

export function magicLinkBody(url: string): string {
	return `Open this link to sign in to Davar. It expires in 10 minutes and can be used once.\n\n${url}`;
}

export function mailboxDir(rootDir?: string): string {
	return join(rootDir ?? process.cwd(), "tmp", "sandbox-mail");
}

export async function deliverSandboxMail(
	mail: { to: string[]; subject: string; body: string },
	rootDir?: string,
): Promise<void> {
	for (const address of mail.to) {
		if (!address.endsWith("@example.test")) {
			throw new Error("Sandbox email recipients must use example.test");
		}
	}
	const directory = mailboxDir(rootDir);
	await mkdir(directory, { recursive: true, mode: 0o700 });
	const id = randomUUID();
	await writeFile(
		join(directory, `${id}.json`),
		JSON.stringify({
			id,
			to: mail.to,
			subject: mail.subject,
			body: mail.body,
			created_at: new Date().toISOString(),
		}),
		{ mode: 0o600 },
	);
}

export async function sendSignInMail(input: {
	to: string;
	state: string;
	apiPublicUrl: string;
	mailFrom: string;
	sandbox: boolean;
	rootDir?: string;
	outbox?: SentMail[];
	env?: NodeJS.ProcessEnv;
}): Promise<void> {
	const url = magicLink(input.state, input.apiPublicUrl);
	const subject = "Sign in to Davar";
	const body = magicLinkBody(url);
	if (input.outbox) {
		input.outbox.push({ to: [input.to], subject, body, createdAt: new Date().toISOString() });
		return;
	}
	if (input.sandbox) {
		await deliverSandboxMail({ to: [input.to], subject, body }, input.rootDir);
		return;
	}
	const env = input.env ?? process.env;
	const message = { from: input.mailFrom, to: input.to, subject, text: body };
	const apiKey = env.RESEND_API_KEY?.trim();
	if (apiKey) {
		const signal = AbortSignal.timeout(mailTimeoutMs);
		let response: Response;
		try {
			response = await fetch("https://api.resend.com/emails", {
				method: "POST",
				headers: {
					Authorization: `Bearer ${apiKey}`,
					"Content-Type": "application/json",
				},
				body: JSON.stringify(message),
				signal,
			});
		} catch (error) {
			if (signal.aborted || (error instanceof Error && error.name === "TimeoutError")) {
				throw new Error("Resend delivery timed out");
			}
			throw new Error("Resend delivery failed");
		}
		if (!response.ok) {
			throw new Error(`Resend delivery failed (HTTP ${response.status})`);
		}
		return;
	}
	const transport = nodemailer.createTransport({
		connectionTimeout: mailTimeoutMs,
		greetingTimeout: mailTimeoutMs,
		socketTimeout: mailTimeoutMs,
		host: env.SMTP_HOST ?? "localhost",
		port: Number(env.SMTP_PORT ?? 25),
		secure: env.SMTP_SECURE === "1",
		auth:
			env.SMTP_USER && env.SMTP_PASS
				? { user: env.SMTP_USER, pass: env.SMTP_PASS }
				: undefined,
	});
	await transport.sendMail(message);
}
