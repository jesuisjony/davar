import { bymCredit, bymUrl } from "@davar/shared/bym";

export function BymAttribution() {
	return (
		<a
			href={bymUrl}
			target="_blank"
			rel="noreferrer"
			className="px-2 py-1 text-xs text-[var(--text-secondary)]"
		>
			{bymCredit}
		</a>
	);
}
