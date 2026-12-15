import { useEffect, useState, useSyncExternalStore } from "react";
import { webSession } from "../../services/productApi";

export function useWebSession() {
	const [callback] = useState(() => {
		if (typeof window === "undefined") return null;
		const query = new URLSearchParams(window.location.search);
		if (query.get("error") === "expired_or_used_link") return "expired";
		return query.get("code") ? "exchange" : null;
	});
	const state = useSyncExternalStore(
		webSession.subscribe,
		webSession.getSnapshot,
		webSession.getSnapshot,
	);
	useEffect(() => {
		const code = new URLSearchParams(window.location.search).get("code");
		if (callback)
			window.history.replaceState(null, "", window.location.pathname);
		void webSession.restore(code).catch(() => {});
	}, [callback]);
	const expiredLink =
		callback === "expired" ||
		(callback === "exchange" &&
			["expired_handoff", "invalid_handoff", "not_found"].includes(
				state.error ?? "",
			));
	return { ...state, callback, expiredLink };
}
