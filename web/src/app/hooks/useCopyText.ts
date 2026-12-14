import { scheduleCopiedReset } from "@davar/shared/commentaryChat";
import { useEffect, useState } from "react";

function copyWithCommand(text: string): boolean {
	try {
		const field = document.createElement("textarea");
		field.value = text;
		field.setAttribute("readonly", "");
		field.style.position = "fixed";
		field.style.left = "-9999px";
		document.body.appendChild(field);
		field.select();
		const copied = document.execCommand("copy");
		field.remove();
		return copied;
	} catch {
		return false;
	}
}

export function useCopyText(text: string): {
	copied: boolean;
	copy: () => void;
} {
	const [copied, setCopied] = useState(false);
	useEffect(() => scheduleCopiedReset(copied, setCopied), [copied]);
	const copy = () => {
		try {
			const write = navigator.clipboard?.writeText(text);
			if (!write) {
				if (copyWithCommand(text)) setCopied(true);
				return;
			}
			void write.then(
				() => setCopied(true),
				() => {
					if (copyWithCommand(text)) setCopied(true);
				},
			);
		} catch {
			if (copyWithCommand(text)) setCopied(true);
		}
	};
	return { copied, copy };
}
