import type { SignInProvider } from "./productContracts";

export const telegram = { enabled: false };

export function visibleProvider(provider: SignInProvider) {
	return provider !== "telegram" || telegram.enabled;
}
