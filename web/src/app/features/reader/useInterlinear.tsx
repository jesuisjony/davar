import { useEffect, useState } from "react";
import type { AppLanguage } from "../../hooks/useTranslation";
import {
	type Glosses,
	loadGlosses,
	resolveGloss,
} from "../../services/interlinear";

export function useInterlinear(enabled: boolean, language: AppLanguage) {
	const [glosses, setGlosses] = useState<Glosses>();
	useEffect(() => {
		if (enabled && !glosses) {
			void loadGlosses().then(setGlosses, () => setGlosses(undefined));
		}
	}, [enabled, glosses]);

	if (!enabled || !glosses) return;
	return (text: string, strong?: string) => {
		const gloss = resolveGloss(glosses, strong, language);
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
