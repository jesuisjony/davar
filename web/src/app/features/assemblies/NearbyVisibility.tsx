import { useId } from "react";
import { PillToggle } from "../../components/PillToggle";

export function NearbyVisibility({
	label,
	description,
	value,
	disabled,
	onChange,
}: {
	label: string;
	description: string;
	value: boolean;
	disabled: boolean;
	onChange: (value: boolean) => void;
}) {
	const id = useId();
	return (
		<label htmlFor={id} className="qahal-toggle-row qahal-card cursor-pointer">
			<span className="min-w-0 flex-1">
				<span className="block text-[15px] font-medium">{label}</span>
				<span id={`${id}-description`} className="block qahal-row-meta">
					{description}
				</span>
			</span>
			<PillToggle
				id={id}
				describedBy={`${id}-description`}
				label={label}
				value={value}
				disabled={disabled}
				onChange={onChange}
			/>
		</label>
	);
}
