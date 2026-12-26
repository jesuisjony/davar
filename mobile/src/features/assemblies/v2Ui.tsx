import type { ReactNode } from "react";
import {
	Modal,
	Pressable,
	Switch,
	Text,
	TextInput,
	View,
	type KeyboardTypeOptions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import {
	Check,
	ChevronLeft,
	ChevronRight,
	X,
} from "lucide-react-native";
import { Card, useProductStyle } from "../product/ui";

export function BackLink({
	label,
	onPress,
	testID,
}: {
	label: string;
	onPress: () => void;
	testID?: string;
}) {
	const { colors, rtl } = useProductStyle();
	const Icon = rtl ? ChevronRight : ChevronLeft;
	return (
		<Pressable
			testID={testID}
			accessibilityRole="button"
			accessibilityLabel={label}
			onPress={onPress}
			style={{
				flexDirection: rtl ? "row-reverse" : "row",
				alignItems: "center",
				alignSelf: rtl ? "flex-end" : "flex-start",
				gap: 4,
				paddingVertical: 4,
			}}
		>
			<Icon size={18} color={colors.primaryDeep} strokeWidth={1.9} />
			<Text
				style={{
					fontFamily: "Inter_500Medium",
					fontSize: 15,
					color: colors.primaryDeep,
				}}
			>
				{label}
			</Text>
		</Pressable>
	);
}

export function QuietTabs<T extends string>({
	items,
	active,
	onSelect,
	disabled = false,
}: {
	items: { key: T; label: string; testID?: string }[];
	active: T;
	onSelect: (key: T) => void;
	disabled?: boolean;
}) {
	const { colors, rtl } = useProductStyle();
	return (
		<View
			style={{
				flexDirection: rtl ? "row-reverse" : "row",
				gap: 24,
				borderBottomWidth: 1,
				borderColor: colors.border,
			}}
		>
			{items.map((item) => {
				const selected = item.key === active;
				return (
					<Pressable
						key={item.key}
						testID={item.testID}
						accessibilityRole="tab"
						accessibilityLabel={item.label}
						accessibilityState={{ selected }}
						disabled={disabled}
						onPress={() => onSelect(item.key)}
						style={{
							flexShrink: 1,
							paddingVertical: 10,
							borderBottomWidth: 2,
							borderColor: selected ? colors.primary : "transparent",
							marginBottom: -1,
						}}
					>
						<Text
							style={{
								fontFamily: selected ? "Inter_600SemiBold" : "Inter_400Regular",
								fontSize: 15,
								color: selected ? colors.textPrimary : colors.textSecondary,
							}}
						>
							{item.label}
						</Text>
					</Pressable>
				);
			})}
		</View>
	);
}

function RowText({
	title,
	description,
	titleSize,
}: {
	title: string;
	description?: string | null;
	titleSize: number;
}) {
	const { colors, rtl } = useProductStyle();
	const align = {
		textAlign: rtl ? ("right" as const) : ("left" as const),
		writingDirection: rtl ? ("rtl" as const) : ("ltr" as const),
	};
	return (
		<View style={{ flex: 1, gap: 4 }}>
			<Text
				style={{
					fontFamily: "Inter_500Medium",
					fontSize: titleSize,
					color: colors.textPrimary,
					...align,
				}}
			>
				{title}
			</Text>
			{description ? (
				<Text
					style={{
						fontFamily: "Inter_400Regular",
						fontSize: 13,
						color: colors.textSecondary,
						...align,
					}}
				>
					{description}
				</Text>
			) : null}
		</View>
	);
}

export function ListRow({
	leading,
	title,
	meta,
	trailing,
	onPress,
	testID,
	card = false,
}: {
	leading: ReactNode;
	title: string;
	meta?: string | null;
	trailing?: ReactNode;
	onPress?: () => void;
	testID?: string;
	card?: boolean;
}) {
	const { colors, rtl } = useProductStyle();
	const Chevron = rtl ? ChevronLeft : ChevronRight;
	const inner = (
		<View
			style={{
				flexDirection: rtl ? "row-reverse" : "row",
				alignItems: "center",
				gap: 16,
				paddingVertical: card ? 0 : 16,
				borderBottomWidth: card ? 0 : 1,
				borderColor: colors.border,
			}}
		>
			{leading}
			<RowText title={title} description={meta} titleSize={17} />
			{trailing !== undefined ? (
				trailing
			) : onPress ? (
				<Chevron size={16} color={colors.textSecondary} />
			) : null}
		</View>
	);

	const content = card ? <Card>{inner}</Card> : inner;
	if (!onPress) return content;
	return (
		<Pressable
			testID={testID}
			accessibilityRole="button"
			accessibilityLabel={title}
			accessibilityHint={card && meta ? meta : undefined}
			onPress={onPress}
		>
			{content}
		</Pressable>
	);
}

export function FactLine({
	label,
	value,
	tone = "default",
	onPress,
}: {
	label: string;
	value: string;
	tone?: "default" | "accent" | "warning";
	onPress?: () => void;
}) {
	const { colors, rtl } = useProductStyle();
	const valueColor =
		tone === "accent"
			? colors.primaryDeep
			: tone === "warning"
				? "#9A6B2F"
				: colors.textPrimary;
	const content = (
		<View
			style={{
				flexDirection: rtl ? "row-reverse" : "row",
				justifyContent: "space-between",
				alignItems: "center",
				gap: 16,
				paddingVertical: 14,
				borderBottomWidth: 1,
				borderColor: colors.border,
			}}
		>
			<Text
				style={{
					fontFamily: "Inter_400Regular",
					fontSize: 14,
					color: colors.textSecondary,
				}}
			>
				{label}
			</Text>
			<Text
				numberOfLines={1}
				style={{
					flexShrink: 1,
					fontFamily: "Inter_400Regular",
					fontSize: 15,
					color: valueColor,
					textAlign: rtl ? "left" : "right",
				}}
			>
				{value}
			</Text>
		</View>
	);
	if (!onPress) return content;
	return (
		<Pressable accessibilityRole="button" onPress={onPress}>
			{content}
		</Pressable>
	);
}

export function PrimaryButton({
	label,
	onPress,
	disabled = false,
	keepOpacity = false,
	destructive = false,
	testID,
}: {
	label: string;
	onPress: () => void;
	disabled?: boolean;
	keepOpacity?: boolean;
	destructive?: boolean;
	testID?: string;
}) {
	const { colors } = useProductStyle();
	return (
		<Pressable
			testID={testID}
			accessibilityRole="button"
			accessibilityLabel={label}
			disabled={disabled}
			onPress={onPress}
			style={({ pressed }) => ({
				borderRadius: 16,
				opacity: disabled && !keepOpacity ? 0.45 : pressed ? 0.8 : 1,
				shadowColor: colors.shadowDark,
				shadowOffset: { width: 2, height: 3 },
				shadowOpacity: 0.4,
				shadowRadius: 8,
				elevation: 2,
			})}
		>
			{destructive ? (
				<View
					style={{
						minHeight: 48,
						borderRadius: 16,
						backgroundColor: "#D4183D",
						alignItems: "center",
						justifyContent: "center",
						paddingVertical: 12,
						paddingHorizontal: 22,
					}}
				>
					<Text
						style={{
							color: "#FFFFFF",
							fontFamily: "Inter_500Medium",
							fontSize: 15,
						}}
					>
						{label}
					</Text>
				</View>
			) : (
				<LinearGradient
					colors={[colors.primary, colors.primaryDark]}
					start={{ x: 0, y: 0 }}
					end={{ x: 1, y: 1 }}
					style={{
						minHeight: 48,
						borderRadius: 16,
						alignItems: "center",
						justifyContent: "center",
						paddingVertical: 12,
						paddingHorizontal: 22,
					}}
				>
					<Text
						style={{
							color: "#FFFFFF",
							fontFamily: "Inter_500Medium",
							fontSize: 15,
						}}
					>
						{label}
					</Text>
				</LinearGradient>
			)}
		</Pressable>
	);
}

export function QuietButton({
	label,
	accessibilityLabel = label,
	onPress,
	disabled = false,
	centered = false,
	expanded,
	testID,
}: {
	label: string;
	accessibilityLabel?: string;
	onPress: () => void;
	disabled?: boolean;
	centered?: boolean;
	expanded?: boolean;
	testID?: string;
}) {
	const { colors, rtl } = useProductStyle();
	return (
		<Pressable
			testID={testID}
			accessibilityRole="button"
			accessibilityLabel={accessibilityLabel}
			accessibilityState={{ expanded, disabled }}
			disabled={disabled}
			onPress={onPress}
			style={({ pressed }) => ({
				paddingVertical: 10,
				alignSelf: centered ? "center" : rtl ? "flex-end" : "flex-start",
				opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
			})}
		>
			<Text
				style={{
					fontFamily: "Inter_500Medium",
					fontSize: 15,
					color: colors.primaryDeep,
				}}
			>
				{label}
			</Text>
		</Pressable>
	);
}

export function V2Input({
	label,
	hideLabel,
	value,
	onChange,
	placeholder,
	leading,
	keyboardType,
	testID,
}: {
	label: string;
	hideLabel?: boolean;
	value: string;
	onChange: (value: string) => void;
	placeholder?: string;
	leading?: ReactNode;
	keyboardType?: KeyboardTypeOptions;
	testID?: string;
}) {
	const { colors, rtl } = useProductStyle();
	return (
		<View style={{ gap: 8 }}>
			{!hideLabel && (
				<Text
					style={{
						fontFamily: "Inter_400Regular",
						fontSize: 13,
						color: colors.textSecondary,
						textAlign: rtl ? "right" : "left",
					}}
				>
					{label}
				</Text>
			)}
			<View
				style={{
					flexDirection: rtl ? "row-reverse" : "row",
					alignItems: "center",
					gap: 10,
					paddingHorizontal: 14,
					paddingVertical: 12,
					borderRadius: 12,
					borderWidth: 1,
					borderColor: colors.border,
					backgroundColor: colors.surface,
				}}
			>
				{leading}
				<TextInput
					testID={testID}
					accessibilityLabel={label}
					value={value}
					onChangeText={onChange}
					placeholder={placeholder}
					placeholderTextColor={colors.textSecondary}
					keyboardType={keyboardType}
					autoCapitalize="none"
					style={{
						flex: 1,
						fontFamily: "Inter_400Regular",
						fontSize: 14,
						color: colors.textPrimary,
						textAlign: rtl ? "right" : "left",
					}}
				/>
			</View>
		</View>
	);
}

export function OptionRow({
	title,
	description,
	selected,
	disabled = false,
	onPress,
}: {
	title: string;
	description?: string;
	selected: boolean;
	disabled?: boolean;
	onPress: () => void;
}) {
	const { colors, rtl } = useProductStyle();
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={title}
			accessibilityState={{ selected, disabled }}
			disabled={disabled}
			onPress={onPress}
			style={{
				flexDirection: rtl ? "row-reverse" : "row",
				alignItems: "center",
				gap: 16,
				paddingVertical: 16,
				borderBottomWidth: 1,
				borderColor: colors.border,
				opacity: disabled && !selected ? 0.45 : 1,
			}}
		>
			<RowText title={title} description={description} titleSize={16} />
			<View
				style={{
					width: 22,
					height: 22,
					borderRadius: 999,
					borderWidth: selected ? 0 : 1.5,
					borderColor: colors.border,
					backgroundColor: selected ? colors.primary : "transparent",
					alignItems: "center",
					justifyContent: "center",
				}}
			>
				{selected ? <Check size={14} color="#FFFFFF" strokeWidth={2.5} /> : null}
			</View>
		</Pressable>
	);
}

export function ToggleRow({
	title,
	description,
	value,
	disabled = false,
	onValueChange,
}: {
	title: string;
	description?: string;
	value: boolean;
	disabled?: boolean;
	onValueChange: (value: boolean) => void;
}) {
	const { colors, rtl } = useProductStyle();
	return (
		<View
			style={{
				flexDirection: rtl ? "row-reverse" : "row",
				alignItems: "center",
				gap: 12,
			}}
		>
			<RowText title={title} description={description} titleSize={15} />
			<Switch
				accessibilityLabel={title}
				accessibilityHint={description}
				trackColor={{ true: colors.primaryDeep }}
				disabled={disabled}
				value={value}
				onValueChange={onValueChange}
			/>
		</View>
	);
}

export function SheetModal({
	visible,
	title,
	closeLabel,
	onClose,
	children,
	testID,
}: {
	visible: boolean;
	title: string;
	closeLabel: string;
	onClose: () => void;
	children: ReactNode;
	testID?: string;
}) {
	const { colors, rtl } = useProductStyle();
	return (
		<Modal
			visible={visible}
			transparent
			animationType="slide"
			onRequestClose={onClose}
		>
			<View
				style={{
					flex: 1,
					backgroundColor: "rgba(0,0,0,0.3)",
					justifyContent: "flex-end",
				}}
			>
				<View
					testID={testID}
					style={{
						backgroundColor: colors.background,
						borderTopLeftRadius: 32,
						borderTopRightRadius: 32,
						paddingHorizontal: 24,
						paddingTop: 12,
						paddingBottom: 32,
						gap: 20,
						shadowColor: colors.shadowDark,
						shadowOffset: { width: 0, height: -8 },
						shadowOpacity: 0.25,
						shadowRadius: 24,
						elevation: 8,
					}}
				>
					<View
						style={{
							width: 44,
							height: 5,
							borderRadius: 999,
							backgroundColor: colors.border,
							alignSelf: "center",
						}}
					/>
					<View
						style={{
							flexDirection: rtl ? "row-reverse" : "row",
							alignItems: "center",
							justifyContent: "space-between",
							gap: 12,
						}}
					>
						<Text
							accessibilityRole="header"
							style={{
								flex: 1,
								fontFamily: "Manrope_600SemiBold",
								fontSize: 22,
								color: colors.textPrimary,
								textAlign: rtl ? "right" : "left",
							}}
						>
							{title}
						</Text>
						<Pressable
							accessibilityRole="button"
							accessibilityLabel={closeLabel}
							onPress={onClose}
							style={{ padding: 4 }}
						>
							<X size={20} color={colors.textSecondary} />
						</Pressable>
					</View>
					{children}
				</View>
			</View>
		</Modal>
	);
}

export function SkeletonRow() {
	const { colors, rtl } = useProductStyle();
	return (
		<View
			style={{
				flexDirection: rtl ? "row-reverse" : "row",
				alignItems: "center",
				gap: 16,
				paddingVertical: 16,
				borderBottomWidth: 1,
				borderColor: colors.border,
			}}
		>
			<View
				style={{
					width: 22,
					height: 22,
					borderRadius: 999,
					backgroundColor: colors.border,
				}}
			/>
			<View style={{ flex: 1, gap: 8 }}>
				<View
					style={{
						width: 160,
						height: 12,
						borderRadius: 6,
						backgroundColor: colors.border,
					}}
				/>
				<View
					style={{
						width: 100,
						height: 10,
						borderRadius: 6,
						backgroundColor: colors.border,
					}}
				/>
			</View>
		</View>
	);
}
