import type { ProductClient } from "./productClient";
import type { SignInProvider } from "./productContracts";

export { brands } from "./signInBrands";

export function validEmail(email: string): boolean {
	if (email.length > 254) return false;
	const [local, domain, extra] = email.split("@");
	if (
		!local ||
		local.length > 64 ||
		!domain?.includes(".") ||
		extra !== undefined
	)
		return false;
	return (
		local
			.split(".")
			.every((part) => /^[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+$/u.test(part)) &&
		domain
			.split(".")
			.every((part) =>
				/^[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?$/u.test(part),
			)
	);
}

export async function loadProviders(
	api: Pick<ProductClient, "request">,
): Promise<Set<SignInProvider>> {
	try {
		const { providers } = await api.request<{
			providers: { id: SignInProvider; available: boolean }[];
		}>("/auth/providers", { public: true });
		return new Set(
			providers
				.filter((provider) => provider.available)
				.map((provider) => provider.id),
		);
	} catch {
		return new Set(["email"]);
	}
}

const resendLabels = {
	en: "Resend link",
	es: "Reenviar enlace",
	he: "שליחה חוזרת של הקישור",
	fr: "Renvoyer le lien",
};

export function resendLabel(language: string, seconds: number) {
	const label = resendLabels[language as keyof typeof resendLabels] ?? resendLabels.en;
	if (!seconds) return label;
	return `${label} · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function watchResend(deadline: number, update: (seconds: number) => void) {
	if (!deadline) return;
	const tick = () => {
		const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
		update(remaining);
		if (!remaining) clearInterval(timer);
	};
	const timer = setInterval(tick, 1000);
	tick();
	return () => clearInterval(timer);
}

export function resendDeadline() {
	return Date.now() + 60_000;
}
