const SPLASH_SEEN_KEY = "davar.assemblies.splashSeen";
const PENDING_CODE_KEY = "davar.assemblies.pendingCode";

export function hasSeenAssembliesSplash() {
	try {
		return window.localStorage.getItem(SPLASH_SEEN_KEY) === "true";
	} catch {
		return false;
	}
}

export function markAssembliesSplashSeen() {
	try {
		window.localStorage.setItem(SPLASH_SEEN_KEY, "true");
	} catch {
		// The entry screen remains usable when persistent storage is unavailable.
	}
}

// Keep the invitation through the authentication callback, then discard it.
export function loadPendingAssemblyCode() {
	try {
		return window.sessionStorage.getItem(PENDING_CODE_KEY);
	} catch {
		return null;
	}
}

export function savePendingAssemblyCode(code: string) {
	window.sessionStorage.setItem(PENDING_CODE_KEY, code);
}

export function clearPendingAssemblyCode() {
	try {
		window.sessionStorage.removeItem(PENDING_CODE_KEY);
		window.localStorage.removeItem(EMAIL_INVITATION_KEY);
	} catch {
		// Storage may be disabled after the code was saved.
	}
}

const EMAIL_INVITATION_KEY = "davar.assemblies.emailInvitation";

export function rememberEmailInvitation() {
	const code = loadPendingAssemblyCode();
	if (!code) return;
	try {
		window.localStorage.setItem(
			EMAIL_INVITATION_KEY,
			JSON.stringify({
				code,
				expiresAt: Date.now() + 10 * 60 * 1000,
			}),
		);
	} catch {}
}

export function restoreEmailInvitation() {
	if (loadPendingAssemblyCode()) return;
	try {
		const stored = window.localStorage.getItem(EMAIL_INVITATION_KEY);
		if (!stored) return;
		const { code, expiresAt } = JSON.parse(stored);
		if (typeof code === "string" && expiresAt > Date.now()) {
			savePendingAssemblyCode(code);
		} else {
			window.localStorage.removeItem(EMAIL_INVITATION_KEY);
		}
	} catch {}
}
