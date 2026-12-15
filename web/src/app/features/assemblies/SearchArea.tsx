import { MapPin, Minus, Plus } from "lucide-react";
import { useId } from "react";

const actions = {
	en: ["Narrow area", "Widen area"],
	es: ["Reducir área", "Ampliar área"],
	fr: ["Réduire la zone", "Élargir la zone"],
	he: ["צמצום האזור", "הרחבת האזור"],
};

export function SearchArea({ city, distance, language, radius, change }: {
	city: string;
	distance: string;
	language: string;
	radius: number;
	change: (radius: string) => void;
}) {
	const pattern = useId();
	const labels = actions[language as keyof typeof actions] ?? actions.en;
	return (
		<div className="relative isolate overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--background)]">
			<svg aria-hidden="true" viewBox="0 0 420 166" className="w-full min-h-40">
				<title>{city}</title>
				<defs>
					<pattern id={pattern} width="88" height="62" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)">
						<path d="M0 62V0H88M34 0V62M34 31H88" stroke="var(--text-secondary)" strokeOpacity=".16" strokeWidth="1.2" fill="none" />
					</pattern>
				</defs>
				<rect width="420" height="166" fill={`url(#${pattern})`} />
				<g stroke="var(--text-secondary)" strokeOpacity=".24" fill="none">
					<path d="M-8 126 Q56 57 142 77 T320 31 L390 -5 M31 -6 L84 48 125 181 M227 -5 L249 42 240 77 310 173 M-6 41 L93 124 182 120 442 39" strokeWidth="2" />
					<path d="M0 156 C98 123 140 169 232 143 S317 76 422 94" strokeWidth="5" />
				</g>
				<circle cx="210" cy="83" r={24 + Math.sqrt(radius) * 5.5} fill="var(--accent)" fillOpacity=".12" stroke="var(--accent)" strokeDasharray="4 4" className="motion-safe:transition-all" />
			</svg>
			<div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1">
				<MapPin aria-hidden="true" size={24} className="text-[var(--accent-deep)]" />
				<span className="max-w-[60%] truncate rounded-full bg-[var(--background)] px-3 py-1 text-sm font-medium">{city}</span>
			</div>
			<div className="absolute end-2 top-1/2 flex -translate-y-1/2 flex-col divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--background)]">
				{[1, -1].map((direction) => (
					<button
						key={direction}
						type="button"
						className="grid size-11 place-items-center text-[var(--accent-deep)] disabled:opacity-40"
						aria-label={labels[direction > 0 ? 1 : 0]}
						disabled={direction > 0 ? radius >= 100 : radius <= 1}
						onClick={() => change(String(Math.min(100, Math.max(1, radius + direction * 5))))}
					>
						{direction > 0 ? <Plus aria-hidden="true" size={18} /> : <Minus aria-hidden="true" size={18} />}
					</button>
				))}
			</div>
			<output className="absolute start-3 bottom-2 rounded-lg bg-[var(--background)] px-2 text-xs">{distance}</output>
		</div>
	);
}
