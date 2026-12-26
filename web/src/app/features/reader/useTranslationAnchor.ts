import { useLayoutEffect, useRef } from "react";

export function useTranslationAnchor(verse: string | null, pending: boolean) {
	const content = useRef<HTMLDivElement>(null);
	const anchor = useRef<{ verse: string; top: number } | null>(null);
	useLayoutEffect(() => {
		const node = content.current;
		const panel = node?.parentElement;
		const previous = anchor.current;
		anchor.current = null;
		if (!verse || !node || !panel) return;
		if (pending) {
			anchor.current = {
				verse,
				top:
					node.getBoundingClientRect().top - panel.getBoundingClientRect().top,
			};
		} else if (previous?.verse === verse) {
			node.style.alignSelf = "flex-start";
			node.style.marginTop = `${previous.top}px`;
		} else return;
		const reset = () => {
			anchor.current = null;
			node.style.alignSelf = "";
			node.style.marginTop = "";
		};
		window.addEventListener("resize", reset);
		return () => {
			window.removeEventListener("resize", reset);
			node.style.alignSelf = "";
			node.style.marginTop = "";
		};
	}, [verse, pending]);
	return content;
}
