import { type ReactNode, useEffect, useReducer, useState } from "react";
import {
	AccessibilityInfo,
	Animated,
	Easing,
	Linking,
	Modal,
	Platform,
	Pressable,
	ScrollView,
	Text,
	TextInput,
	View,
} from "react-native";
import Constants from "expo-constants";
import Markdown, { MarkdownIt } from "react-native-markdown-display";
import MaskedView from "@react-native-masked-view/masked-view";
import { LinearGradient } from "expo-linear-gradient";
import {
	ArrowUp,
	BookOpen,
	Check,
	ChevronDown,
	Copy as CopyIcon,
	ExternalLink,
	Lock,
	MessageSquare,
	Pencil,
	RefreshCw,
	Square,
	ThumbsDown,
	ThumbsUp,
	X,
} from "lucide-react-native";
import {
	chatStore,
	citedMarkdown,
	idleChat,
	type Reply,
	replyInProgress,
	rotateThinking,
	type Starter,
	scheduleCopiedReset,
	thinkingInterval,
	thinkingPhrases,
	visibleContent,
} from "@davar/shared/commentaryChat";
import {
	canSendFeedback,
	feedbackConfirmationMs,
	feedbackReducer,
	initialFeedback,
	scheduleFeedbackDismissal,
	sendAnswerFeedback,
} from "@davar/shared/answerFeedback";
import { commentaryCitationLabel } from "@davar/shared/commentaryCitations";
import type { ChatMessage, Citation } from "@davar/shared/productContracts";
import { translate, useTranslation } from "@/src/i18n/useTranslation";
import type { AppLanguage } from "@/src/services/storage";
import { productApi } from "../account/session";
import { useProductStyle } from "../product/ui";

type Icon = typeof BookOpen;

export function useChat() {
	const [state, setState] = useState(idleChat);
	const [store] = useState(() => chatStore(setState));
	return { ...store, state };
}

export function useChatColors() {
	const { colors, rtl } = useProductStyle();
	const dark = colors.background === "#3C3836";
	return {
		colors,
		rtl,
		row: rtl ? ("row-reverse" as const) : ("row" as const),
		start: rtl ? ("right" as const) : ("left" as const),
		accent: dark ? colors.primaryLight : colors.primaryDeep,
		glow: dark ? "#92B5E81A" : "#7AA0D61F",
		raised: {
			shadowColor: colors.shadowDark,
			shadowOffset: { width: 4, height: 4 },
			shadowOpacity: 0.35,
			shadowRadius: 10,
			elevation: 3,
		},
	};
}

export function IconButton({
	label,
	icon: Glyph,
	onPress,
	disabled,
	selected,
	size = 40,
}: {
	label: string;
	icon: Icon;
	onPress: () => void;
	disabled?: boolean;
	selected?: boolean;
	size?: number;
}) {
	const { colors, accent } = useChatColors();
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={label}
			accessibilityState={{ disabled: !!disabled, selected }}
			hitSlop={4}
			disabled={disabled}
			onPress={onPress}
			style={{
				width: size,
				height: size,
				alignItems: "center",
				justifyContent: "center",
				opacity: disabled ? 0.4 : 1,
			}}
		>
			<Glyph size={18} color={selected ? accent : colors.textSecondary} strokeWidth={selected ? 2.5 : 1.75} />
		</Pressable>
	);
}

export function Pill({
	testID,
	label,
	icon: Glyph,
	onPress,
	disabled,
}: {
	label: string;
	icon?: Icon;
	testID?: string;
	onPress: () => void;
	disabled?: boolean;
}) {
	const { row, accent } = useChatColors();
	return (
		<Pressable
			testID={testID}
			accessibilityRole="button"
			accessibilityLabel={label}
			disabled={disabled}
			onPress={onPress}
			style={({ pressed }) => ({
				flexDirection: row,
				alignItems: "center",
				gap: 6,
				paddingVertical: 8,
				paddingHorizontal: 12,
				borderRadius: 999,
				opacity: disabled ? 0.4 : pressed ? 0.6 : 1,
			})}
		>
			{Glyph ? <Glyph size={14} color={accent} /> : null}
			<Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: accent }}>
				{label}
			</Text>
		</Pressable>
	);
}

export function Sheet({
	open,
	title,
	onClose,
	children,
}: {
	open: boolean;
	title: string;
	onClose: () => void;
	children: ReactNode;
}) {
	const { t } = useTranslation();
	const { colors, row, start } = useChatColors();
	return (
		<Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
			<Pressable
				accessibilityLabel={t("commentaryChat.close")}
				onPress={onClose}
				style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.3)" }}
			/>
			<View
				accessibilityViewIsModal
				style={{
					maxHeight: "85%",
					backgroundColor: colors.background,
					borderTopLeftRadius: 28,
					borderTopRightRadius: 28,
					paddingHorizontal: 24,
					paddingTop: 16,
					paddingBottom: 36,
					gap: 12,
				}}
			>
				<View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
					<Text
						accessibilityRole="header"
						style={{
							flex: 1,
							fontFamily: "Inter_600SemiBold",
							fontSize: 17,
							color: colors.textPrimary,
							textAlign: start,
						}}
					>
						{title}
					</Text>
					<IconButton label={t("commentaryChat.close")} icon={X} onPress={onClose} />
				</View>
				<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
					{children}
				</ScrollView>
			</View>
		</Modal>
	);
}

export function Question({ text, onEdit }: { text: string; onEdit?: () => void }) {
	const { t } = useTranslation();
	const { colors, rtl, start } = useChatColors();
	return (
		<View style={{ alignItems: rtl ? "flex-start" : "flex-end", gap: 2 }}>
			<View
				accessible
				accessibilityLabel={`${t("commentaryChat.you")}: ${text}`}
				style={{
					maxWidth: "85%",
					paddingVertical: 10,
					paddingHorizontal: 16,
					borderRadius: 20,
					backgroundColor: colors.surfaceElevated,
				}}
			>
				<Text
					selectable
					style={{
						fontFamily: "Inter_400Regular",
						fontSize: 15,
						lineHeight: 22,
						color: colors.textPrimary,
						textAlign: start,
						writingDirection: rtl ? "rtl" : "ltr",
					}}
				>
					{text}
				</Text>
			</View>
			{onEdit ? (
				<IconButton label={t("commentaryChat.edit")} icon={Pencil} size={32} onPress={onEdit} />
			) : null}
		</View>
	);
}

export function Thinking() {
	const { t } = useTranslation();
	const { colors, rtl, start } = useChatColors();
	const [phrase, setPhrase] = useState(0);
	const [width, setWidth] = useState(0);
	const [sweep] = useState(() => new Animated.Value(0));
	useEffect(() => rotateThinking(setPhrase), []);
	useEffect(() => {
		let loop: Animated.CompositeAnimation | undefined;
		let mounted = true;
		void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
			if (!mounted || reduced) return;
			loop = Animated.loop(
				Animated.timing(sweep, {
					toValue: 1,
					duration: thinkingInterval,
					easing: Easing.inOut(Easing.ease),
					useNativeDriver: true,
				}),
			);
			loop.start();
		});
		return () => {
			mounted = false;
			loop?.stop();
		};
	}, [sweep]);
	const label = t(`commentaryChat.thinking.${thinkingPhrases[phrase]}`);
	const band = width * 0.6;
	const text = (
		<Text
			style={{
				fontFamily: "Inter_400Regular",
				fontSize: 14,
				color: colors.textSecondary,
				textAlign: start,
				writingDirection: rtl ? "rtl" : "ltr",
			}}
		>
			{label}
		</Text>
	);
	return (
		<View
			accessible
			accessibilityLabel={label}
			accessibilityLiveRegion="polite"
			onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
			style={{ alignSelf: rtl ? "flex-end" : "flex-start" }}
		>
			<MaskedView maskElement={text}>
				{text}
				<Animated.View
					style={{
						position: "absolute",
						top: 0,
						bottom: 0,
						left: 0,
						width: band,
						transform: [
							{
								translateX: sweep.interpolate({
									inputRange: [0, 1],
									outputRange: rtl ? [width, -band] : [-band, width],
								}),
							},
						],
					}}
				>
					<LinearGradient
						colors={[colors.textSecondary, colors.textPrimary, colors.textSecondary]}
						start={{ x: 0, y: 0.5 }}
						end={{ x: 1, y: 0.5 }}
						style={{ flex: 1 }}
					/>
				</Animated.View>
			</MaskedView>
		</View>
	);
}

function CopyAnswer({ text }: { text: string }) {
	const { t } = useTranslation();
	const [copied, setCopied] = useState(false);
	useEffect(() => scheduleCopiedReset(copied, setCopied), [copied]);
	return (
		<IconButton
			label={t(copied ? "commentaryChat.copied" : "commentaryChat.copy")}
			icon={copied ? Check : CopyIcon}
			onPress={async () => {
				const Clipboard = await import("expo-clipboard");
				await Clipboard.setStringAsync(text);
				setCopied(true);
			}}
		/>
	);
}

export function AnswerText({
	content,
	citations,
	onCite,
}: {
	content: string;
	citations: Citation[];
	onCite: (citation: Citation) => void;
}) {
	const { t } = useTranslation();
	const { colors, rtl, start, accent, glow } = useChatColors();
	return (
		<Markdown
			rules={{
				link: (node, children, _parents, styles) => {
					const number = String(node.children[0]?.content ?? "");
					const citation =
						node.attributes.title === "citation" ? citations[Number(number) - 1] : undefined;
					const chip = {
						fontFamily: "Inter_600SemiBold",
						fontSize: 11,
						color: accent,
						backgroundColor: glow,
					};
					if (node.attributes.title === "draft")
						return (
							<Text key={node.key} style={chip}>
								{` ${number} `}
							</Text>
						);
					if (!citation) {
						const href =
							typeof node.attributes.href === "string"
								? node.attributes.href
								: "";
						return (
							<Text
								key={node.key}
								accessibilityRole={/^https?:\/\//i.test(href) ? "link" : undefined}
								onPress={
									/^https?:\/\//i.test(href)
										? () => void Linking.openURL(href).catch(() => undefined)
										: undefined
								}
								style={styles.link}
							>
								{children}
							</Text>
						);
					}
					return (
						<Text
							key={node.key}
							accessibilityRole="button"
							accessibilityLabel={t("commentaryChat.citation", {
								number,
								label: commentaryCitationLabel(citation),
							})}
							onPress={() => onCite(citation)}
							style={chip}
						>
							{` ${number} `}
						</Text>
					);
				},
			}}
			style={{
				body: {
					color: colors.textPrimary,
					fontFamily: "Inter_400Regular",
					fontSize: 15,
					lineHeight: 24,
					writingDirection: rtl ? "rtl" : "ltr",
					textAlign: start,
				},
				link: { color: accent },
				code_inline: { color: colors.textPrimary, backgroundColor: colors.surfaceElevated },
				blockquote: { color: colors.textPrimary, backgroundColor: colors.surfaceElevated },
			}}
		>
			{citedMarkdown({ content, citations })}
		</Markdown>
	);
}

function Sources({
	citations,
	onCite,
}: {
	citations: Citation[];
	onCite: (citation: Citation) => void;
}) {
	const { t } = useTranslation();
	const { colors, row, start, accent } = useChatColors();
	const [open, setOpen] = useState(false);
	return (
		<View style={{ gap: 2 }}>
			<Pressable
				accessibilityRole="button"
				accessibilityState={{ expanded: open }}
				onPress={() => setOpen(!open)}
				style={{ flexDirection: row, alignItems: "center", gap: 4, paddingVertical: 6 }}
			>
				<Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: colors.textSecondary }}>
					{t("commentaryChat.sourcesCount", { count: citations.length })}
				</Text>
				<ChevronDown
					size={14}
					color={colors.textSecondary}
					style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}
				/>
			</Pressable>
			{open
				? citations.map((citation, index) => (
						<Pressable
							key={`${citation.source_url} ${commentaryCitationLabel(citation)}`}
							accessibilityRole="button"
							onPress={() => onCite(citation)}
							style={{ flexDirection: row, gap: 10, paddingVertical: 6 }}
						>
							<Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: accent }}>
								{index + 1}
							</Text>
							<Text
								style={{
									flex: 1,
									fontFamily: "Inter_400Regular",
									fontSize: 13,
									color: colors.textSecondary,
									textAlign: start,
								}}
							>
								{commentaryCitationLabel(citation)}
							</Text>
						</Pressable>
					))
				: null}
		</View>
	);
}

function FeedbackConfirmation() {
	const { t } = useTranslation();
	const { accent, start } = useChatColors();
	const [progress] = useState(() => new Animated.Value(0));
	useEffect(() => {
		let mounted = true;
		void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
			if (!mounted) return;
			if (reduced) {
				progress.setValue(0.5);
				return;
			}
			Animated.timing(progress, {
				toValue: 1,
				duration: feedbackConfirmationMs,
				easing: Easing.linear,
				useNativeDriver: true,
			}).start();
		});
		return () => {
			mounted = false;
			progress.stopAnimation();
		};
	}, [progress]);

	return (
		<Animated.Text
			accessibilityLiveRegion="polite"
			numberOfLines={2}
			style={{
				flex: 1,
				alignSelf: "center",
				color: accent,
				textAlign: start,
				lineHeight: 20,
				paddingHorizontal: 8,
				maxHeight: 40,
				opacity: progress.interpolate({
					inputRange: [0, 0.1, 0.9, 1],
					outputRange: [0, 1, 1, 0],
				}),
			}}
		>
			{t("commentaryChat.feedbackSent")}
		</Animated.Text>
	);
}

const feedbackOptions = [
	{ rating: "up", label: "commentaryChat.feedbackUp", icon: ThumbsUp },
	{ rating: "down", label: "commentaryChat.feedbackDown", icon: ThumbsDown },
	{ rating: null, label: "commentaryChat.feedbackNote", icon: MessageSquare },
] as const;

function AnswerActions({
	message,
	onRegenerate,
}: {
	message: ChatMessage;
	onRegenerate?: () => void;
}) {
	const { t, language } = useTranslation();
	const { colors, row, rtl, start } = useChatColors();
	const [feedback, dispatch] = useReducer(feedbackReducer, initialFeedback);
	const sending = feedback.status === "sending";
	const submitted = feedback.status === "sent" || feedback.status === "dismissed";

	useEffect(() => {
		if (feedback.status === "sent") return scheduleFeedbackDismissal(dispatch);
	}, [feedback.status]);

	function send() {
		return sendAnswerFeedback(productApi, message, feedback, dispatch, {
			locale: language,
			platform: Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web",
			app_version: Constants.expoConfig?.version ?? Constants.nativeAppVersion ?? "unknown",
		});
	}

	return (
		<>
			<View style={{ flexDirection: row, marginHorizontal: -10 }}>
				{message.state === "complete" ? <CopyAnswer text={message.content} /> : null}
				{onRegenerate ? (
					<IconButton
						label={t("commentaryChat.regenerate")}
						icon={RefreshCw}
						onPress={onRegenerate}
					/>
				) : null}
				{message.state === "complete" && !submitted
					? feedbackOptions.map(({ rating, label, icon }) => (
							<IconButton
								key={label}
								label={t(label)}
								icon={icon}
								selected={feedback.status !== "closed" && feedback.rating === rating}
								disabled={sending}
								onPress={() => dispatch({ type: "open", rating })}
							/>
						))
					: null}
				{feedback.status === "sent" ? <FeedbackConfirmation /> : null}
			</View>
			{!submitted && feedback.status !== "closed" ? (
				<>
					<TextInput
						testID="feedback-input"
						accessibilityLabel={t("commentaryChat.feedbackPrompt")}
						placeholder={t("commentaryChat.feedbackPrompt")}
						placeholderTextColor={colors.askPlaceholder}
						value={feedback.text}
						onChangeText={(text) => dispatch({ type: "text", text })}
						editable={!sending}
						multiline
						maxLength={2000}
						style={{
							backgroundColor: colors.askField,
							color: colors.textPrimary,
							borderRadius: 16,
							padding: 12,
							maxHeight: 140,
							fontFamily: "Inter_400Regular",
							fontSize: 15,
							textAlign: start,
							writingDirection: rtl ? "rtl" : "ltr",
						}}
					/>
					{feedback.status === "failed" ? (
						<Text accessibilityRole="alert" style={{ color: colors.textPrimary, textAlign: start }}>
							{t("commentaryChat.feedbackError")}
						</Text>
					) : null}
					<View style={{ flexDirection: row, justifyContent: "flex-end" }}>
						<Pill
							label={t("commentaryChat.feedbackCancel")}
							disabled={sending}
							onPress={() => dispatch({ type: "cancel" })}
						/>
						<Pill
							testID="feedback-send"
							label={t("commentaryChat.feedbackSend")}
							disabled={!canSendFeedback(feedback)}
							onPress={send}
						/>
					</View>
				</>
			) : null}
		</>
	);
}

export function Answer({
	message,
	reply,
	onCite,
	onRegenerate,
}: {
	message: ChatMessage;
	reply: Reply;
	onCite: (citation: Citation) => void;
	onRegenerate?: () => void;
}) {
	const { t } = useTranslation();
	const { colors, start } = useChatColors();
	if (message.state === "pending") return <Thinking />;
	const citations = message.citations ?? [];
	const revealing = reply.kind === "revealing" && reply.messageId === message.id;
	return (
		<View accessibilityLabel={t("commentaryChat.davar")} style={{ gap: 6 }}>
			{message.state === "failed" ? (
				<Text
					style={{
						fontFamily: "Inter_400Regular",
						fontSize: 14,
						color: colors.textSecondary,
						textAlign: start,
					}}
				>
					{t("commentaryChat.answerFailed")}
				</Text>
			) : (
				<AnswerText
					content={visibleContent(reply, message)}
					citations={citations}
					onCite={onCite}
				/>
			)}
			{revealing ? null : (
				<>
					{citations.length ? <Sources citations={citations} onCite={onCite} /> : null}
					<AnswerActions message={message} onRegenerate={onRegenerate} />
				</>
			)}
		</View>
	);
}

export function Suggestions({
	label,
	items,
	onPick,
	language,
}: {
	label: string;
	items: Starter[];
	onPick: (question: string) => void;
	language?: AppLanguage;
}) {
	const { t } = useTranslation();
	const write = language
		? (key: string, params?: Record<string, string | number>) => translate(language, key, params)
		: t;
	const { colors, rtl, start } = useChatColors();
	return (
		<View
			accessibilityLabel={label}
			style={{ flexDirection: "column", alignItems: rtl ? "flex-start" : "flex-end", gap: 8 }}
		>
			{items.map(({ key, params }) => {
				const question = write(key, params);
				return (
					<Pressable
						key={key}
						accessibilityRole="button"
						accessibilityLabel={question}
						onPress={() => onPick(question)}
						style={({ pressed }) => ({
							paddingVertical: 10,
							paddingHorizontal: 14,
							borderRadius: 16,
							backgroundColor: colors.surfaceElevated,
							opacity: pressed ? 0.7 : 1,
						})}
					>
						<Text
							style={{
								fontFamily: "Inter_400Regular",
								fontSize: 13,
								lineHeight: 18,
								color: colors.textPrimary,
								textAlign: start,
							}}
						>
							{question}
						</Text>
					</Pressable>
				);
			})}
		</View>
	);
}

export function Notice({
	title,
	message,
	alert,
	actions,
}: {
	title?: string;
	message: string;
	alert?: boolean;
	actions: ReactNode;
}) {
	const { colors, rtl, row, start, accent, glow } = useChatColors();
	return (
		<View accessibilityRole={alert ? "alert" : undefined} style={{ gap: 8 }}>
			{title ? (
				<>
					<View
						style={{
							alignSelf: rtl ? "flex-end" : "flex-start",
							width: 40,
							height: 40,
							borderRadius: 20,
							alignItems: "center",
							justifyContent: "center",
							backgroundColor: glow,
						}}
					>
						<Lock size={18} color={accent} />
					</View>
					<Text
						accessibilityRole="header"
						style={{
							fontFamily: "Inter_600SemiBold",
							fontSize: 19,
							color: colors.textPrimary,
							textAlign: start,
						}}
					>
						{title}
					</Text>
				</>
			) : null}
			<Text
				style={{
					fontFamily: "Inter_400Regular",
					fontSize: 14,
					lineHeight: 21,
					color: colors.textSecondary,
					textAlign: start,
				}}
			>
				{message}
			</Text>
			<View style={{ flexDirection: row, flexWrap: "wrap", marginHorizontal: -12 }}>{actions}</View>
		</View>
	);
}

const excerptMarkdown = MarkdownIt("zero").enable("emphasis");

export function SourceSheet({
	citation,
	onClose,
	onOpen,
}: {
	citation: Citation | null;
	onClose: () => void;
	onOpen: (url: string) => void;
}) {
	const { t } = useTranslation();
	const { colors, start, accent, rtl } = useChatColors();
	return (
		<Sheet
			open={!!citation}
			title={citation?.title || citation?.attribution || t("commentaryChat.sources")}
			onClose={onClose}
		>
			{citation?.excerpt ? (
				<Markdown
					markdownit={excerptMarkdown}
					rules={{
						textgroup: (node, children, _parents, styles) => (
							<Text key={node.key} selectable style={styles.textgroup}>
								{children}
							</Text>
						),
					}}
					style={{
						textgroup: {
							fontFamily: "Inter_400Regular",
							fontSize: 15,
							lineHeight: 24,
							color: colors.textPrimary,
							textAlign: start,
							writingDirection: rtl ? "rtl" : "ltr",
						},
						strong: { fontFamily: "Inter_700Bold" },
						body: {
							borderLeftWidth: rtl ? 0 : 2,
							borderRightWidth: rtl ? 2 : 0,
							borderColor: accent,
							paddingHorizontal: 14,
						},
						paragraph: { marginTop: 0, marginBottom: 0 },
					}}
				>
					{citation.excerpt}
				</Markdown>
			) : null}
			{citation ? (
				<>
					<Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: colors.textSecondary, textAlign: start }}>
						{[commentaryCitationLabel(citation), citation.attribution].filter(Boolean).join(" · ")}
					</Text>
					<View style={{ alignItems: rtl ? "flex-end" : "flex-start", marginHorizontal: -12 }}>
						<Pill
							label={t("commentaryChat.openSource")}
							icon={ExternalLink}
							onPress={() => onOpen(citation.source_url)}
						/>
					</View>
				</>
			) : null}
		</Sheet>
	);
}

export function Composer({
	value,
	onChange,
	reply,
	placeholder,
	note,
	editing,
	onCancelEdit,
	onSend,
	onStop,
	disabled,
}: {
	value: string;
	onChange: (value: string) => void;
	reply: Reply;
	placeholder: string;
	note?: string;
	editing: boolean;
	onCancelEdit: () => void;
	onSend: () => void;
	onStop: () => void;
	disabled: boolean;
}) {
	const { t } = useTranslation();
	const { colors, rtl, row, start, raised } = useChatColors();
	const inProgress = replyInProgress(reply);
	const canSend = !disabled && !!value.trim() && !inProgress;
	return (
		<View style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8, gap: 6 }}>
			{editing ? (
				<View style={{ flexDirection: row, alignItems: "center", gap: 6, paddingHorizontal: 8 }}>
					<Pencil size={14} color={colors.textSecondary} />
					<Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, color: colors.textSecondary, textAlign: start }}>
						{t("commentaryChat.editing")}
					</Text>
					<Pill label={t("commentaryChat.cancelEdit")} onPress={onCancelEdit} />
				</View>
			) : null}
			<View
				style={{
					flexDirection: row,
					alignItems: "flex-end",
					gap: 8,
					paddingVertical: 6,
					paddingLeft: rtl ? 6 : 18,
					paddingRight: rtl ? 18 : 6,
					borderRadius: 26,
					backgroundColor: colors.askField,
					...raised,
				}}
			>
				<TextInput
					testID="commentary-input"
					accessibilityLabel={t("commentaryChat.composerLabel")}
					placeholder={placeholder}
					placeholderTextColor={colors.askPlaceholder}
					value={value}
					onChangeText={onChange}
					multiline
					style={{
						flex: 1,
						maxHeight: 160,
						minHeight: 40,
						paddingVertical: 10,
						color: colors.textPrimary,
						fontFamily: "Inter_400Regular",
						fontSize: 15,
						textAlign: start,
					}}
				/>
				<Pressable
					testID="commentary-send"
					accessibilityRole="button"
					accessibilityLabel={t(inProgress ? "commentaryChat.stop" : "commentaryChat.send")}
					disabled={!inProgress && !canSend}
					onPress={inProgress ? onStop : onSend}
					style={{
						width: 40,
						height: 40,
						borderRadius: 20,
						alignItems: "center",
						justifyContent: "center",
						backgroundColor: inProgress || canSend ? colors.primary : colors.surfaceElevated,
					}}
				>
					{inProgress ? (
						<Square size={14} color="#FFFFFF" fill="#FFFFFF" />
					) : (
						<ArrowUp size={18} color={canSend ? "#FFFFFF" : colors.textSecondary} />
					)}
				</Pressable>
			</View>
			{note ? (
				<Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: colors.textSecondary, textAlign: "center" }}>
					{note}
				</Text>
			) : null}
		</View>
	);
}
