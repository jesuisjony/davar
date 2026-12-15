import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";

const mailTimeoutMs = 10_000;

export interface SentMail {
	to: string[];
	subject: string;
	body: string;
	html: string;
	createdAt: string;
}

export function magicLink(state: string, apiPublicUrl: string): string {
	const base = apiPublicUrl.replace(/\/$/, "");
	return `${base}/api/v1/auth/email/callback?state=${encodeURIComponent(state)}`;
}

const signInCopy = {
	fr: {
		subject: "Connexion à Davar",
		action: "Se connecter",
		expiry: "Ce lien expire dans 10 minutes et ne peut servir qu’une fois.",
		notice: "Si vous n’avez pas demandé ce message, vous pouvez l’ignorer.",
	},
	en: {
		subject: "Sign in to Davar",
		action: "Sign in",
		expiry: "This link expires in 10 minutes and can be used only once.",
		notice: "If you didn’t request this email, you can ignore it.",
	},
	es: {
		subject: "Inicia sesión en Davar",
		action: "Iniciar sesión",
		expiry: "Este enlace vence en 10 minutos y solo se puede usar una vez.",
		notice: "Si no solicitaste este correo, puedes ignorarlo.",
	},
	he: {
		subject: "כניסה ל־Davar",
		action: "כניסה",
		expiry: "הקישור תקף ל־10 דקות וניתן להשתמש בו פעם אחת בלבד.",
		notice: "אם לא ביקשת לקבל את ההודעה הזו, אפשר להתעלם ממנה.",
	},
};

function signInMessage(url: string, language?: string) {
	const lang = language === "fr" || language === "es" || language === "he" ? language : "en";
	const dir = lang === "he" ? "rtl" : "ltr";
	const { subject, action, expiry, notice } = signInCopy[lang];
	const body = [subject, action, url, expiry, notice].join("\n\n");
	const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<body style="margin:0;background:#fffdf9">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" dir="${dir}">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:460px">
<tr><td align="${dir === "rtl" ? "right" : "left"}" style="padding:12px;font:16px/1.5 Arial,sans-serif;color:#253651">
<img src="cid:davar-logo" width="42" height="42" alt="" style="display:block;border-radius:10px;margin-bottom:24px">
<h1 style="font-size:26px;margin:0 0 24px">${subject}</h1>
<a href="${Bun.escapeHTML(url)}" style="display:inline-block;background:#3d5a8c;color:#ffffff;padding:12px 26px;border-radius:12px;font-weight:bold;text-decoration:none">${action}</a>
<p style="margin:20px 0 24px;color:#465973">${expiry}</p>
<p style="margin:0;padding-top:16px;border-top:1px solid #dde3eb;font-size:14px;color:#596980">${notice}</p>
</td></tr></table>
</td></tr></table>
</body></html>`;
	return { subject, body, html };
}

export function mailboxDir(rootDir?: string): string {
	return join(rootDir ?? process.cwd(), "tmp", "sandbox-mail");
}

export async function deliverSandboxMail(
	mail: Omit<SentMail, "createdAt">,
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
			...mail,
			created_at: new Date().toISOString(),
		}),
		{ mode: 0o600 },
	);
}

export async function sendSignInMail(input: {
	to: string;
	state: string;
	language?: string;
	apiPublicUrl: string;
	mailFrom: string;
	sandbox: boolean;
	rootDir?: string;
	outbox?: SentMail[];
	env?: NodeJS.ProcessEnv;
}): Promise<void> {
	const url = magicLink(input.state, input.apiPublicUrl);
	const { subject, body, html: template } = signInMessage(url, input.language);
	const logo = await Bun.file(new URL("./davar.png", import.meta.url)).bytes();
	const html = input.outbox || input.sandbox
		? template.replace("cid:davar-logo", `data:image/png;base64,${Buffer.from(logo).toString("base64")}`)
		: template;
	if (input.outbox) {
		input.outbox.push({ to: [input.to], subject, body, html, createdAt: new Date().toISOString() });
		return;
	}
	if (input.sandbox) {
		await deliverSandboxMail({ to: [input.to], subject, body, html }, input.rootDir);
		return;
	}
	const env = input.env ?? process.env;
	const message = { from: input.mailFrom, to: input.to, subject, text: body, html };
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
				body: JSON.stringify({
					...message,
					attachments: [{
						filename: "davar.png",
						content: Buffer.from(logo).toString("base64"),
						content_id: "davar-logo",
						content_type: "image/png",
					}],
				}),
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
	await transport.sendMail({
		...message,
		attachments: [{ filename: "davar.png", content: Buffer.from(logo), cid: "davar-logo", contentType: "image/png" }],
	});
}
