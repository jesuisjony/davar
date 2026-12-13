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
