import { useEffect, useState } from "react";
import { useProductCapabilities } from "../../hooks/useProductCapabilities";

export function useInitialReaderPaint(verseReady: boolean) {
	const { resolved } = useProductCapabilities();
	const ready = resolved && verseReady;
	const [revealed, setRevealed] = useState(
		() =>
			ready ||
			performance.getEntriesByName("davar-early-translation").length > 0,
	);
	useEffect(() => {
		if (revealed) return;
		if (ready) {
			setRevealed(true);
			return;
		}
		const timer = setTimeout(() => setRevealed(true), 400);
		return () => clearTimeout(timer);
	}, [ready, revealed]);
	return ready || revealed;
}
