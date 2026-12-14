import { type LucideIcon, X } from "lucide-react";
import {
	type KeyboardEvent,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";

export const focusRing =
	"focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-deep)]";
export const raised =
	"shadow-[4px_4px_12px_var(--neomorph-shadow-dark),-4px_-4px_12px_var(--neomorph-shadow-light)]";
const iconButton = `inline-flex size-10 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--text-primary)] disabled:opacity-40 ${focusRing}`;

export function IconButton({
	label,
	icon: Icon,
	onClick,
	disabled,
	className = "",
	expanded,
	pressed,
	popup,
}: {
	label: string;
	icon: LucideIcon;
	onClick: () => void;
	disabled?: boolean;
	className?: string;
	expanded?: boolean;
	pressed?: boolean;
	popup?: "menu" | "dialog";
}) {
	return (
		<button
			type="button"
			aria-label={label}
			title={label}
			aria-expanded={expanded}
			aria-pressed={pressed}
			aria-haspopup={popup}
			disabled={disabled}
			onClick={onClick}
			className={`${iconButton} ${className}`}
		>
			<Icon size={18} strokeWidth={1.75} aria-hidden="true" />
		</button>
	);
}

export function Sheet({
	open,
	title,
	closeLabel,
	onClose,
	children,
}: {
	open: boolean;
	title: string;
	closeLabel: string;
	onClose: () => void;
	children: ReactNode;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		const element = dialog.current;
		if (!element) return;
		if (open && !element.open) element.showModal();
		if (!open && element.open) element.close();
	}, [open]);
	return (
		<dialog
			ref={dialog}
			aria-label={title}
			onClose={onClose}
			onCancel={(event) => {
				event.preventDefault();
				onClose();
			}}
			onKeyDown={(event) => {
				if (event.key === "Escape") onClose();
			}}
			onClick={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
			className="m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-[28px] bg-[var(--background)] p-0 text-[var(--text-primary)] backdrop:bg-black/30 sm:m-auto sm:max-w-lg sm:rounded-[28px]"
		>
			{open ? (
				<div className="space-y-4 px-6 pb-7 pt-5">
					<div className="flex items-center gap-3">
						<h2 className="min-w-0 flex-1 text-[17px] font-semibold leading-snug">
							{title}
						</h2>
						<IconButton
							label={closeLabel}
							icon={X}
							onClick={onClose}
							className="-me-2"
						/>
					</div>
					{children}
				</div>
			) : null}
		</dialog>
	);
}

export type MenuItem = {
	label: string;
	icon: LucideIcon;
	onSelect: () => void;
	disabled?: boolean;
};

function menuEntries(root: HTMLElement | null): HTMLElement[] {
	return [...(root?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
}

export function Menu({
	label,
	icon,
	items,
}: {
	label: string;
	icon: LucideIcon;
	items: MenuItem[];
}) {
	const [open, setOpen] = useState(false);
	const root = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!open) return;
		menuEntries(root.current)[0]?.focus();
		const dismiss = (event: MouseEvent) => {
			if (!root.current?.contains(event.target as Node)) setOpen(false);
		};
		document.addEventListener("mousedown", dismiss);
		return () => document.removeEventListener("mousedown", dismiss);
	}, [open]);
	const close = () => {
		setOpen(false);
		root.current?.querySelector<HTMLElement>("[aria-haspopup]")?.focus();
	};
	const move = (event: KeyboardEvent) => {
		if (event.key === "Escape") return close();
		const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
		if (!step) return;
		event.preventDefault();
		const list = menuEntries(root.current);
		const index = list.indexOf(document.activeElement as HTMLElement);
		list[(index + step + list.length) % list.length]?.focus();
	};
	return (
		<div ref={root} className="relative">
			<IconButton
				label={label}
				icon={icon}
				popup="menu"
				expanded={open}
				onClick={() => setOpen(!open)}
			/>
			{open ? (
				<div
					role="menu"
					aria-label={label}
					onKeyDown={move}
					className={`absolute end-0 top-full z-30 mt-2 min-w-56 rounded-2xl bg-[var(--background)] p-1.5 ${raised}`}
				>
					{items.map(({ label: name, icon: Icon, onSelect, disabled }) => (
						<button
							key={name}
							type="button"
							role="menuitem"
							disabled={disabled}
							onClick={() => {
								close();
								onSelect();
							}}
							className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm hover:bg-[var(--muted)] disabled:opacity-40 ${focusRing}`}
						>
							<Icon
								size={16}
								strokeWidth={1.75}
								aria-hidden="true"
								className="text-[var(--text-secondary)]"
							/>
							{name}
						</button>
					))}
				</div>
			) : null}
		</div>
	);
}
