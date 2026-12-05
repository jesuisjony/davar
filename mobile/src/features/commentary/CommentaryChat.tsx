import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Linking, Pressable, Text, View } from "react-native";
import Markdown from "react-native-markdown-display";
import {
	ArrowLeft,
	ArrowRight,
	BookOpen,
	Check,
	Copy as CopyIcon,
	Lock,
	RefreshCw,
	Sparkles,
} from "lucide-react-native";
import {
	type ChatEvent,
	type ChatState,
	chatReducer,
	citedMarkdown,
	idleChat,
	type Reply,
	visibleContent,
} from "@davar/shared/commentaryChat";
import { commentaryCitationLabel } from "@davar/shared/commentaryCitations";
import type { ChatMessage } from "@davar/shared/productContracts";
import { useTranslation } from "@/src/i18n/useTranslation";
import { Action, useProductStyle } from "../product/ui";

const revealDelay = 30;

export function useChat() {
	const latest = useRef(idleChat);
	const [state, setState] = useState(idleChat);
	const dispatch = useCallback((event: ChatEvent) => {
		latest.current = chatReducer(latest.current, event);
		setState(latest.current);
	}, []);
	useEffect(() => {
		if (state.reply.kind !== "revealing") return;
		const timer = setTimeout(() => dispatch({ type: "revealed" }), revealDelay);
		return () => clearTimeout(timer);
	}, [state.reply, dispatch]);
	const current = useCallback((): ChatState => latest.current, []);
	return { state, dispatch, latest: current };
}

function openSource(url: string) {
	if (/^https?:\/\//i.test(url)) void Linking.openURL(url);
}

function useChatColors() {
	const { colors, rtl } = useProductStyle();
	const dark = colors.background === "#3C3836";
	return {
		colors,
		rtl,
		accent: dark ? colors.primaryLight : colors.primaryDeep,
		glow: dark ? "#92B5E81A" : "#7AA0D61F",
	};
}

export function UserBubble({ text }: { text: string }) {
	const { t } = useTranslation();
	const { colors, rtl } = useChatColors();
	return (
		<View
			accessible
			accessibilityLabel={`${t("commentaryChat.you")}: ${text}`}
			style={{
				alignSelf: rtl ? "flex-start" : "flex-end",
				maxWidth: "85%",
				paddingVertical: 10,
				paddingHorizontal: 14,
				borderRadius: 18,
				backgroundColor: colors.primary,
			}}
		>
			<Text
				selectable
				style={{
					fontFamily: "Inter_500Medium",
					fontSize: 14,
					lineHeight: 21,
					color: "#FFFFFF",
					writingDirection: rtl ? "rtl" : "ltr",
				}}
			>
				{text}
			</Text>
		</View>
	);
}

export function Typing() {
	const { t } = useTranslation();
	const { colors, rtl, accent } = useChatColors();
	const [pulse] = useState(() => new Animated.Value(0));
	useEffect(() => {
		const loop = Animated.loop(
			Animated.timing(pulse, {
				toValue: 1,
				duration: 900,
				useNativeDriver: true,
			}),
		);
		loop.start();
		return () => loop.stop();
	}, [pulse]);
	return (
		<View
			accessible
			accessibilityLabel={t("commentaryChat.writing")}
			style={{
				alignSelf: rtl ? "flex-end" : "flex-start",
				flexDirection: "row",
				gap: 6,
				paddingVertical: 14,
				paddingHorizontal: 16,
				borderRadius: 12,
				borderWidth: 1,
				borderColor: colors.border,
				backgroundColor: colors.surfaceElevated,
			}}
		>
			{[0, 1, 2].map((dot) => (
				<Animated.View
					key={dot}
					style={{
						width: 6,
						height: 6,
						borderRadius: 3,
						backgroundColor: accent,
						opacity: pulse.interpolate({
							inputRange: [0, 0.33, 0.66, 1],
							outputRange: [0, 1, 2, 3].map((step) =>
								step === dot + 1 ? 1 : 0.3,
							),
						}),
					}}
				/>
			))}
		</View>
	);
}

function CopyAnswer({ text }: { text: string }) {
	const { t } = useTranslation();
	const { colors } = useChatColors();
	const [copied, setCopied] = useState(false);
	useEffect(() => {
		if (!copied) return;
		const timer = setTimeout(() => setCopied(false), 2000);
		return () => clearTimeout(timer);
	}, [copied]);
	const Icon = copied ? Check : CopyIcon;
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={t(copied ? "commentaryChat.copied" : "commentaryChat.copy")}
			onPress={async () => {
				const Clipboard = await import("expo-clipboard");
				await Clipboard.setStringAsync(text);
				setCopied(true);
			}}
			style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
		>
			<Icon size={18} color={colors.textSecondary} strokeWidth={1.7} />
		</Pressable>
	);
}

export function Answer({
	message,
	reply,
	onRetry,
}: {
	message: ChatMessage;
	reply: Reply;
	onRetry?: () => void;
}) {
	const { t } = useTranslation();
	const { colors, rtl, accent } = useChatColors();
	if (message.state === "pending") return <Typing />;
	const citations = message.citations ?? [];
	const settled = !(reply.kind === "revealing" && reply.messageId === message.id);
	const chip = {
		fontFamily: "Inter_600SemiBold",
		fontSize: 11,
		color: colors.secondary,
		backgroundColor: colors.background,
	};
	return (
		<View
			style={{
				alignSelf: "stretch",
				gap: 10,
				padding: 14,
				borderRadius: 12,
				borderWidth: 1,
				borderColor: colors.border,
				backgroundColor: colors.surfaceElevated,
			}}
		>
			{message.state === "failed" ? (
				<Text
					style={{
						fontFamily: "Inter_400Regular",
						fontSize: 14,
						color: colors.textSecondary,
						textAlign: rtl ? "right" : "left",
					}}
				>
					{t("commentaryChat.answerFailed")}
				</Text>
			) : (
				<Markdown
					rules={{
						link: (node, children, _parents, styles) => {
							const href = String(node.attributes.href ?? "");
							if (node.attributes.title !== "citation")
								return (
									<Text
										key={node.key}
										accessibilityRole="link"
										style={styles.link}
										onPress={() => openSource(href)}
									>
										{children}
									</Text>
								);
							const number = String(node.children[0]?.content ?? "");
							const citation = citations[Number(number) - 1];
							return (
								<Text
									key={node.key}
									accessibilityRole="link"
									accessibilityLabel={t("commentaryChat.citation", {
										number,
										label: citation ? commentaryCitationLabel(citation) : href,
									})}
									style={chip}
									onPress={() => openSource(href)}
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
							fontSize: 14,
							lineHeight: 22,
							writingDirection: rtl ? "rtl" : "ltr",
							textAlign: rtl ? "right" : "left",
						},
						link: { color: accent },
						code_inline: {
							color: colors.textPrimary,
							backgroundColor: colors.background,
						},
						blockquote: {
							color: colors.textPrimary,
							backgroundColor: colors.background,
						},
					}}
				>
					{citedMarkdown({
						content: visibleContent(reply, message),
						citations: message.citations,
					})}
				</Markdown>
			)}
			{settled && citations.length ? (
				<View
					accessibilityLabel={t("commentaryChat.sources")}
					style={{
						flexDirection: rtl ? "row-reverse" : "row",
						flexWrap: "wrap",
						gap: 6,
					}}
				>
					{citations.map((source, index) => (
						<Pressable
							key={`${source.source_url} ${commentaryCitationLabel(source)}`}
							accessibilityRole="link"
							onPress={() => openSource(source.source_url)}
							style={{
								maxWidth: "100%",
								paddingVertical: 6,
								paddingHorizontal: 10,
								borderRadius: 999,
								borderWidth: 1,
								borderColor: colors.border,
								backgroundColor: colors.background,
							}}
						>
							<Text style={{ ...chip, backgroundColor: undefined }}>
								{`[${index + 1}] ${commentaryCitationLabel(source)}`}
							</Text>
						</Pressable>
					))}
				</View>
			) : null}
			{settled ? (
				<View style={{ flexDirection: rtl ? "row-reverse" : "row", margin: -8 }}>
					{message.state === "complete" ? <CopyAnswer text={message.content} /> : null}
					{onRetry ? (
						<Pressable
							accessibilityRole="button"
							accessibilityLabel={t("common.retry")}
							onPress={onRetry}
							style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
						>
							<RefreshCw size={18} color={colors.textSecondary} strokeWidth={1.7} />
						</Pressable>
					) : null}
				</View>
			) : null}
		</View>
	);
}

export function AccessBadge({ label }: { label: string }) {
	const { rtl, accent, glow } = useChatColors();
	return (
		<View
			style={{
				alignSelf: rtl ? "flex-end" : "flex-start",
				flexDirection: rtl ? "row-reverse" : "row",
				gap: 6,
				paddingVertical: 6,
				paddingHorizontal: 10,
				borderRadius: 999,
				backgroundColor: glow,
			}}
		>
			<Sparkles size={14} color={accent} />
			<Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: accent }}>
				{label}
			</Text>
		</View>
	);
}

export function FailureNotice({
	message,
	onRetry,
	disabled,
}: {
	message: string;
	onRetry: () => void;
	disabled: boolean;
}) {
	const { t } = useTranslation();
	const { colors, rtl } = useChatColors();
	return (
		<View
			accessibilityRole="alert"
			style={{
				gap: 10,
				padding: 14,
				borderRadius: 12,
				borderWidth: 1,
				borderColor: colors.border,
				backgroundColor: colors.surfaceElevated,
			}}
		>
			<Text
				style={{
					fontFamily: "Inter_400Regular",
					fontSize: 14,
					color: colors.textPrimary,
					textAlign: rtl ? "right" : "left",
				}}
			>
				{message}
			</Text>
			<Action label={t("common.retry")} onPress={onRetry} disabled={disabled} />
		</View>
	);
}

export function QuotaNotice({
	onReadArticles,
	onConnect,
}: {
	onReadArticles: () => void;
	onConnect?: () => void;
}) {
	const { t } = useTranslation();
	const { colors, accent, glow } = useChatColors();
	return (
		<View
			style={{
				alignItems: "center",
				gap: 12,
				padding: 20,
				borderRadius: 12,
				borderWidth: 1,
				borderColor: colors.border,
				backgroundColor: colors.surfaceElevated,
			}}
		>
			<View
				style={{
					width: 56,
					height: 56,
					borderRadius: 28,
					alignItems: "center",
					justifyContent: "center",
					backgroundColor: glow,
				}}
			>
				<Lock size={24} color={accent} />
			</View>
			<Text
				accessibilityRole="header"
				style={{
					fontFamily: "Manrope_600SemiBold",
					fontSize: 22,
					textAlign: "center",
					color: colors.textPrimary,
				}}
			>
				{t("commentaryChat.quotaTitle")}
			</Text>
			<Text
				style={{
					fontFamily: "Inter_400Regular",
					fontSize: 14,
					lineHeight: 21,
					textAlign: "center",
					color: colors.textSecondary,
				}}
			>
				{t("commentaryChat.quotaArticles")}
				{onConnect ? ` ${t("commentaryChat.quotaConnect")}` : ""}
			</Text>
			<View style={{ alignSelf: "stretch", gap: 8 }}>
				<Action label={t("commentaryChat.readArticles")} onPress={onReadArticles} />
				{onConnect ? (
					<Action label={t("commentaryChat.connectAi")} onPress={onConnect} />
				) : null}
			</View>
		</View>
	);
}

export function StarterRow({
	label,
	icon: Icon = BookOpen,
	onPress,
}: {
	label: string;
	icon?: typeof BookOpen;
	onPress: () => void;
}) {
	const { colors, rtl, accent } = useChatColors();
	const Arrow = rtl ? ArrowLeft : ArrowRight;
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={label}
			onPress={onPress}
			style={{
				flexDirection: rtl ? "row-reverse" : "row",
				alignItems: "center",
				gap: 10,
				padding: 14,
				borderRadius: 12,
				borderWidth: 1,
				borderColor: colors.border,
				backgroundColor: colors.surfaceElevated,
			}}
		>
			<Icon size={18} color={accent} strokeWidth={1.7} />
			<Text
				style={{
					flex: 1,
					fontFamily: "Inter_500Medium",
					fontSize: 14,
					color: colors.textPrimary,
					textAlign: rtl ? "right" : "left",
				}}
			>
				{label}
			</Text>
			<Arrow size={16} color={colors.textSecondary} />
		</Pressable>
	);
}
