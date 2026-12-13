import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, spyOn, test } from "bun:test";
import nodemailer from "nodemailer";

import { sendSignInMail } from "../src/services/mailer.js";

type SmtpOptions = {
	host?: string;
	port?: number;
	secure?: boolean;
	auth?: { user?: string; pass?: string };
};

const transports: SmtpOptions[] = [];
let deliveryError: Error | undefined;

const createTransport = spyOn(nodemailer, "createTransport").mockImplementation(((
	options: SmtpOptions,
) => {
	transports.push(options);
	return {
		sendMail: async () => {
			if (deliveryError) throw deliveryError;
			return { messageId: "test" };
		},
	};
}) as unknown as typeof nodemailer.createTransport);

afterAll(() => {
	createTransport.mockRestore();
});

const message = {
	to: "reader@example.com",
	state: "state-token",
	apiPublicUrl: "https://api.example.test",
	mailFrom: "Davar <sign-in@example.test>",
	sandbox: false,
};

function resetTransport(): void {
	transports.length = 0;
	deliveryError = undefined;
}

async function withSilentConsole(run: () => Promise<void>): Promise<string> {
	const names = ["log", "info", "warn", "error", "debug"] as const;
	const printed: string[] = [];
	const saved = names.map((name) => console[name].bind(console));
	for (const name of names) {
		console[name] = (...args: unknown[]) => {
			printed.push(args.map((arg) => String(arg)).join(" "));
		};
	}
	try {
		await run();
	} finally {
		for (const [index, name] of names.entries()) {
			console[name] = saved[index] as (typeof console)[typeof name];
		}
	}
	return printed.join("\n");
}

describe("hosted SMTP password", () => {
	test("SMTP_PASS authenticates hosted mail", async () => {
		resetTransport();
		await sendSignInMail({
			...message,
			env: {
				SMTP_HOST: "smtp.example.test",
				SMTP_PORT: "587",
				SMTP_USER: "mailer",
				SMTP_PASS: "password-from-hono",
			},
		});
		expect(transports).toHaveLength(1);
		expect(transports[0]?.host).toBe("smtp.example.test");
		expect(transports[0]?.port).toBe(587);
		expect(transports[0]?.auth).toEqual({ user: "mailer", pass: "password-from-hono" });
	});

	test("a delivery failure raises and the password is not printed", async () => {
		resetTransport();
		deliveryError = new Error("smtp delivery failed");
		const secret = "password-from-hono";
		let thrown: unknown;
		const printed = await withSilentConsole(async () => {
			try {
				await sendSignInMail({
					...message,
					env: {
						SMTP_USER: "mailer",
						SMTP_PASS: secret,
					},
				});
			} catch (error) {
				thrown = error;
			}
		});
		expect(thrown).toBeInstanceOf(Error);
		expect((thrown as Error).message).toBe("smtp delivery failed");
		expect((thrown as Error).message.includes(secret)).toBe(false);
		expect(printed.includes(secret)).toBe(false);
		expect(transports[0]?.auth?.pass).toBe(secret);
	});

	test("sandbox delivery does not open an SMTP transport", async () => {
		resetTransport();
		const root = await mkdtemp(join(tmpdir(), "davar-mail-"));
		try {
			await sendSignInMail({
				...message,
				to: "reader@example.test",
				sandbox: true,
				rootDir: root,
				env: {
					SMTP_USER: "mailer",
					SMTP_PASS: "password-from-hono",
				},
			});
		} finally {
			await rm(root, { recursive: true, force: true });
		}
		expect(transports).toHaveLength(0);
	});
});

describe("sign-in mail transport", () => {
	const env = { RESEND_API_KEY: crypto.randomUUID() };

	test("Resend receives the magic link over HTTPS without opening SMTP", async () => {
		resetTransport();
		using post = spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 202 }));
		await sendSignInMail({ ...message, env });
		expect(transports).toHaveLength(0);
		expect(post).toHaveBeenCalledTimes(1);
		const [url, options] = post.mock.calls[0]!;
		expect(url).toBe("https://api.resend.com/emails");
		expect(options?.method).toBe("POST");
		const headers = new Headers(options?.headers);
		expect(headers.get("Authorization") === `Bearer ${env.RESEND_API_KEY}`).toBe(true);
		expect(headers.get("Content-Type")).toBe("application/json");
		expect(JSON.parse(String(options?.body))).toEqual({
			from: message.mailFrom,
			to: message.to,
			subject: "Sign in to Davar",
			text: "Open this link to sign in to Davar. It expires in 10 minutes and can be used once.\n\nhttps://api.example.test/api/v1/auth/email/callback?state=state-token",
		});
	});

	test("Resend errors expose only the status and never retry over SMTP", async () => {
		resetTransport();
		using post = spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(env.RESEND_API_KEY, { status: 403 }),
		);
		await expect(sendSignInMail({ ...message, env })).rejects.toThrow(/^Resend delivery failed \(HTTP 403\)$/);
		expect(post).toHaveBeenCalledTimes(1);
		expect(transports).toHaveLength(0);
	});

	test("Resend uses a ten-second deadline and reports timeouts safely", async () => {
		resetTransport();
		const error = new DOMException(env.RESEND_API_KEY, "TimeoutError");
		const signal = AbortSignal.abort(error);
		using timeout = spyOn(AbortSignal, "timeout").mockReturnValue(signal);
		using post = spyOn(globalThis, "fetch").mockRejectedValue(error);
		await expect(sendSignInMail({ ...message, env })).rejects.toThrow(/^Resend delivery timed out$/);
		expect(timeout).toHaveBeenCalledWith(10_000);
		expect(post.mock.calls[0]?.[1]?.signal).toBe(signal);
		expect(transports).toHaveLength(0);
	});

	test("an empty Resend key uses SMTP with ten-second timeouts", async () => {
		resetTransport();
		using post = spyOn(globalThis, "fetch").mockResolvedValue(new Response());
		await sendSignInMail({ ...message, env: { RESEND_API_KEY: "" } });
		expect(post).not.toHaveBeenCalled();
		expect(transports).toHaveLength(1);
		expect(transports[0]).toMatchObject({
			connectionTimeout: 10_000,
			greetingTimeout: 10_000,
			socketTimeout: 10_000,
		});
	});
});
