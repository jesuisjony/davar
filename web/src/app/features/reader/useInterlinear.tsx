import { useEffect, useState } from "react";
import type { AppLanguage } from "../../hooks/useTranslation";
import {
	type BookGlosses,
	type Glosses,
	loadBookGlosses,
	loadGlosses,
	resolveGloss,
} from "../../services/interlinear";

export function useBookGlosses(book: string | undefined) {
	const [context, setContext] = useState<{ book: string; data: BookGlosses }>();
	useEffect(() => {
		if (!book) return;
		let active = true;
		void loadBookGlosses(book).then(
			(data) => {
				if (active) setContext({ book, data });
			},
			() => {
				if (active) setContext(undefined);
			},
		);
		return () => {
			active = false;
		};
	}, [book]);

	return context?.book === book ? context?.data : undefined;
}

export function useInterlinear(
	enabled: boolean,
	language: AppLanguage,
	book: string | undefined,
) {
	const [glosses, setGlosses] = useState<Glosses>();
	useEffect(() => {
		if (enabled && !glosses) {
			void loadGlosses().then(setGlosses, () => setGlosses(undefined));
		}
	}, [enabled, glosses]);

	const context = useBookGlosses(enabled ? book : undefined);
	if (!enabled || !glosses) return;
	return (
		text: string,
		strong: string | undefined,
		chapter: number,
		verse: number,
		index?: number,
	) => {
		const occurrence =
			index !== undefined
				? context?.[`${chapter}:${verse}`]?.[index]
				: undefined;
		const gloss = resolveGloss(glosses, strong, language, occurrence);
		if (!gloss) return text;
		return (
			<span className="inline-flex flex-col items-center text-center leading-[1.4]">
				<span>{text}</span>
				<span
					dir="ltr"
					className="max-w-[15em] text-[0.32em] leading-snug tracking-normal text-[var(--text-secondary)]"
					style={{ fontFamily: "'Inter', sans-serif", wordSpacing: "normal" }}
				>
					{gloss}
				</span>
			</span>
		);
	};
}
