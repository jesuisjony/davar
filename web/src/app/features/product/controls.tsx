import type { ComponentProps } from "react";

const buttonStyles = {
	outline:
		"rounded-full border border-[var(--primary)] bg-[var(--neomorph-bg)]",
	neutral:
		"w-full justify-center rounded-2xl border border-[var(--neomorph-border)] bg-[var(--neomorph-bg)] shadow-[3px_3px_8px_var(--neomorph-shadow-dark),-3px_-3px_8px_var(--neomorph-shadow-light)] enabled:hover:bg-[var(--surface-elevated)]",
	primary:
		"w-full justify-center rounded-2xl bg-[var(--accent-strong)] text-[var(--primary-foreground)] font-semibold enabled:hover:bg-[var(--accent-darker)]",
};

export function ProductButton({
	variant = "outline",
	type = "button",
	...props
}: ComponentProps<"button"> & { variant?: keyof typeof buttonStyles }) {
	return (
		<button
			type={type}
			className={`inline-flex items-center gap-2 px-5 py-3 disabled:opacity-50 disabled:cursor-not-allowed ${buttonStyles[variant]}`}
			{...props}
		/>
	);
}

export function productControls(busy: boolean) {
	const field = (
		label: string,
		value: string,
		set: (value: string) => void,
		options: Pick<
			ComponentProps<"input">,
			| "type"
			| "autoComplete"
			| "dir"
			| "placeholder"
			| "aria-invalid"
			| "aria-describedby"
		> = {},
	) => (
		<label className="flex flex-col gap-2">
			{label}
			<input
				aria-label={label}
				{...options}
				value={value}
				onChange={(e) => set(e.target.value)}
				className="rounded-xl p-3 border border-[var(--neomorph-border)] bg-[var(--neomorph-bg)]"
			/>
		</label>
	);
	const button = (label: string, action: () => void) => (
		<ProductButton disabled={busy} onClick={action}>
			{label}
		</ProductButton>
	);

	return { field, button };
}
