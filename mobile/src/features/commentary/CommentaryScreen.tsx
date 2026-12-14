import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import Markdown from "react-native-markdown-display";
import {
	AccessibilityInfo,
	KeyboardAvoidingView,
	Linking,
	Pressable,
	ScrollView,
	Text,
	View,
} from "react-native";
import {
	SafeAreaView,
	useSafeAreaInsets,
} from "react-native-safe-area-context";
import { getNavigationDockContentPadding } from "@/src/constants/navigationDock";
import {
	ArrowDown,
	ArrowLeft,
	ArrowRight,
	BookOpen,
	Eraser,
	ExternalLink,
	History,
	KeyRound,
	MoreHorizontal,
	Plus,
	RefreshCw,
	Trash2,
} from "lucide-react-native";
import type {
	Article,
	Citation,
	ProviderConnection,
} from "@davar/shared/productContracts";
import {
	awaiting,
	chatFailure,
	contextLabel,
	type ConversationSummary,
	conversationSummaries,
	draftMarkdown,
	draftText,
	chipLocale,
	followUpQuestions,
	historyWith,
	lastQuestion,
	pendingQuestion,
	replyInProgress,
	starterQuestions,
} from "@davar/shared/commentaryChat";
import {
	askQuestion,
	emptyShelf,
	loadArticlePage,
	openConversation,
} from "@davar/shared/commentaryRequests";
import {
	useProductCapabilities,
	capabilitiesStore,
} from "../product/useProductCapabilities";
import { useTranslation } from "@/src/i18n/useTranslation";
import { useAppStore, type AppState } from "@/src/store/useAppStore";
import { ProviderConnections } from "./ProviderConnections";
import { destinationOpen } from "@davar/shared/destinations";
import { productApi, useSession } from "../account/session";
import { useCommentaryContext } from "./context";
import { Copy, Page } from "../product/ui";
import {
	Answer,
	AnswerText,
	Composer,
	IconButton,
	Notice,
	Pill,
	Question,
	Sheet,
	SourceSheet,
	Suggestions,
	Thinking,
	useChat,
	useChatColors,
} from "./CommentaryChat";

function newRequestId() {
	return `request_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function openSource(url: string) {
	if (/^https?:\/\//i.test(url)) void Linking.openURL(url);
}

function useCommentaryCapabilities() {
	const current = useProductCapabilities();
	const [kept, keep] = useState(current);
	if (current.ready && kept !== current) keep(current);
	return current.ready ? current : kept;
}

export default function CommentaryRoute() {
	const { capabilities } = useCommentaryCapabilities();
	const { t } = useTranslation();
	if (!useIsFocused()) return null;
	if (!destinationOpen(capabilities, "commentary")) {
		return (
			<Page title={t("tabs.commentary")}>
				<Copy>{t("featureAvailability.commentaryUnavailable")}</Copy>
			</Page>
		);
	}
	return <CommentaryScreen />;
}

type Sheets = "history" | "menu" | "providers" | null;

function CommentaryScreen() {
	const { capabilities, ready } = useCommentaryCapabilities();
	const { t } = useTranslation();
	const language = useAppStore((state: AppState) => state.language);
	const canConnect =
		capabilities.flags.ai_provider_connections &&
		capabilities.ai.providers.length > 0;
	const account = useSession((s) => s.account);
	const accountId = account?.id;
	const [context, setContext] = useState(() => useCommentaryContext.getState().context);
	useEffect(() => {
		useCommentaryContext.getState().setContext(null);
	}, []);
	const { colors, rtl, row, start, accent, glow } = useChatColors();
	const insets = useSafeAreaInsets();
	const [selectedMode, setMode] = useState<"chat" | "articles">("chat");
	const mode = capabilities.ai.available ? selectedMode : "articles";
	const [shelf, setShelf] = useState(emptyShelf);
	const { articles, nextOffset, loading: articlesLoading } = shelf;
	const [article, setArticle] = useState<Article | null>(null);
	const chat = useChat();
	const { conversation, reply } = chat.state;
	const [history, setHistory] = useState<ConversationSummary[]>([]);
	const [sheet, setSheet] = useState<Sheets>(null);
	const [citation, setCitation] = useState<Citation | null>(null);
	const [prompt, setPrompt] = useState("");
	const [editing, setEditing] = useState(false);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [atBottom, setAtBottom] = useState(true);
	const [connections, setConnections] = useState<ProviderConnection[]>([]);
	const connectedProvider = connections.find((c) =>
		capabilities.ai.providers.includes(c.provider),
	);
	const { dispatch } = chat;
	const [owner, setOwner] = useState(accountId);
	if (owner !== accountId) {
		setOwner(accountId);
		if (owner) {
			dispatch({ type: "cleared" });
			setPrompt("");
			setEditing(false);
		}
		setHistory([]);
		setConnections([]);
	}
	const scroll = useRef<ScrollView>(null);
	const request = useRef<AbortController | null>(null);
	const pending = pendingQuestion(reply);
	const draft = draftText(reply);
	const inProgress = replyInProgress(reply);
	const settled = reply.kind === "idle";
	useEffect(() => {
		if (article) scroll.current?.scrollTo({ y: 0, animated: false });
	}, [article]);
	const loadHistory = useCallback(async () => {
		const response = await productApi.request<unknown>("/conversations");
		setHistory(conversationSummaries(response));
	}, []);
	useEffect(() => {
		if (!accountId) return;
		let active = true;
		productApi
			.request<unknown>("/conversations", { cache: true })
			.then((r) => {
				if (active) setHistory(conversationSummaries(r));
			})
			.catch((e) => setError(e.message));
		if (canConnect)
			productApi
				.request<{ connections: ProviderConnection[] }>("/provider_connections")
				.then((r) => {
					if (active) setConnections(r.connections);
				})
				.catch((e) => setError(e.message));
		return () => {
			active = false;
		};
	}, [accountId, canConnect]);
	useEffect(() => () => request.current?.abort(), []);
	const loadArticles = useCallback(
		(offset = 0) => loadArticlePage(productApi, offset, setShelf),
		[],
	);
	useEffect(() => {
		if (ready && mode === "articles")
			void Promise.resolve()
				.then(() => loadArticles())
				.catch((e) => setError(e.message));
	}, [mode, ready, loadArticles]);
	async function run(action: () => Promise<void>) {
		setBusy(true);
		setError("");
		try {
			await action();
		} catch (e) {
			setError(e instanceof Error ? e.message : t("commentaryChat.unavailable"));
		} finally {
			setBusy(false);
		}
	}
	function showArticles() {
		setSheet(null);
		setMode("articles");
		setArticle(null);
	}
	function startNew(keep = true) {
		setContext(null);
		setPrompt("");
		if (keep && conversation)
			setHistory((saved) => historyWith(saved, conversation));
		setSheet(null);
		setEditing(false);
		dispatch({ type: "cleared" });
	}
	function open(id: string) {
		setContext(null);
		setPrompt("");
		setSheet(null);
		setAtBottom(true);
		setEditing(false);
		dispatch({ type: "opening", conversationId: id });
		void run(() => openConversation(productApi, dispatch, id, { cache: true }));
	}
	async function send(question: string, replace = false) {
		const content = question.trim();
		if (!content || replyInProgress(chat.latest().reply)) return;
		const requestId = newRequestId();
		const conversationId = chat.latest().conversation?.id;
		const controller = new AbortController();
		request.current = controller;
		dispatch({ type: "sent", requestId, question: content, replace });
		setPrompt("");
		setEditing(false);
		setError("");
		setAtBottom(true);
		try {
			if (!useSession.getState().account) {
				const result = await productApi.request<{ token: string }>(
					"/auth/guest",
					{ method: "POST", public: true },
				);
				await useSession.getState().accept(result.token);
			}
			const answered = await askQuestion(
				productApi,
				{
					conversationId,
					content,
					context,
					requestId,
					locale: language,
					replaceLast: replace,
				},
				(text) => dispatch({ type: "delta", requestId, text }),
				controller.signal,
			);
			if (!awaiting(chat.latest(), requestId)) return;
			dispatch({ type: "answered", requestId, conversation: answered });
			AccessibilityInfo.announceForAccessibility(t("commentaryChat.replied"));
			setContext(null);
			await useSession.getState().refresh();
		} catch (e) {
			if (!awaiting(chat.latest(), requestId)) return;
			const failure = chatFailure(e);
			dispatch({ type: "failed", requestId, failure });
			if (failure === "unavailable") void capabilitiesStore.refresh();
		}
	}
	function stop() {
		if (reply.kind === "waiting") {
			request.current?.abort();
			if (!prompt.trim()) setPrompt(reply.question);
		}
		dispatch({ type: "stopped" });
	}
	const connect = canConnect ? () => setSheet("providers") : undefined;
	const items = historyWith(history, conversation);
	const lastAnswer = conversation?.messages.at(-1);
	const previous = lastQuestion(conversation);
	const thread = !!conversation?.messages.length || !!pending;
	const BackIcon = rtl ? ArrowRight : ArrowLeft;
	const chip = contextLabel(context, language);
	const menu = [
		{ label: t("featureAvailability.articles"), icon: BookOpen, onPress: showArticles },
		...(connect
			? [{ label: t("commentaryChat.connectAi"), icon: KeyRound, onPress: connect }]
			: []),
		...(conversation
			? [
					{
						label: t("commentaryChat.resetMemory"),
						icon: Eraser,
						onPress: () => {
							setSheet(null);
							void run(async () => {
								await productApi.request(`/conversations/${conversation.id}/memory`, {
									method: "DELETE",
								});
							});
						},
					},
					{
						label: t("commentaryChat.deleteConversation"),
						icon: Trash2,
						disabled: busy || inProgress,
						onPress: () => {
							setSheet(null);
							void run(async () => {
								await productApi.request(`/conversations/${conversation.id}`, {
									method: "DELETE",
								});
								startNew(false);
								setHistory((saved) =>
									saved.filter((h) => h.id !== conversation.id),
								);
							});
						},
					},
				]
			: []),
	];
	const rowText = {
		flex: 1,
		fontFamily: "Inter_400Regular",
		fontSize: 15,
		color: colors.textPrimary,
		textAlign: start,
	} as const;
	return (
		<SafeAreaView
			edges={["top"]}
			style={{
				flex: 1,
				backgroundColor: colors.background,
				paddingBottom: getNavigationDockContentPadding(insets.bottom),
			}}
		>
			<KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
				<View
					style={{
						paddingHorizontal: 8,
						flexDirection: row,
						alignItems: "center",
						gap: 4,
					}}
				>
					{mode === "articles" ? (
						capabilities.ai.available || article ? (
							<IconButton
								label={t(article ? "featureAvailability.back" : "commentaryChat.backToChat")}
								icon={BackIcon}
								onPress={() => (article ? setArticle(null) : setMode("chat"))}
							/>
						) : null
					) : (
						<IconButton
							label={t("commentaryChat.history")}
							icon={History}
							disabled={!accountId}
							onPress={() => {
								setSheet("history");
								if (accountId) void run(loadHistory);
							}}
						/>
					)}
					<View style={{ flex: 1, flexDirection: row, alignItems: "center" }}>
						{mode === "chat" && chip ? (
							<Text
								numberOfLines={1}
								style={{
									flexShrink: 1,
									paddingVertical: 4,
									paddingHorizontal: 12,
									borderRadius: 999,
									overflow: "hidden",
									backgroundColor: glow,
									color: accent,
									fontFamily: "Inter_600SemiBold",
									fontSize: 12,
								}}
							>
								{chip}
							</Text>
						) : mode === "chat" && conversation ? (
							<Text
								numberOfLines={1}
								style={{ ...rowText, fontSize: 13, color: colors.textSecondary }}
							>
								{conversation.title}
							</Text>
						) : null}
					</View>
					{mode === "chat" ? (
						<>
							<IconButton
								label={t("commentaryChat.newConversation")}
								icon={Plus}
								disabled={busy}
								onPress={() => startNew()}
							/>
							<IconButton
								label={t("commentaryChat.more")}
								icon={MoreHorizontal}
								onPress={() => setSheet("menu")}
							/>
						</>
					) : null}
				</View>
				<ScrollView
					ref={scroll}
					style={{ flex: 1 }}
					onLayout={() => {
						if (mode === "chat" && thread && atBottom) {
							scroll.current?.scrollToEnd({ animated: false });
						}
					}}
					keyboardShouldPersistTaps="handled"
					scrollEventThrottle={100}
					onScroll={({ nativeEvent }) =>
						setAtBottom(
							nativeEvent.contentOffset.y + nativeEvent.layoutMeasurement.height >=
								nativeEvent.contentSize.height - 48,
						)
					}
					onContentSizeChange={() => {
						if (thread && atBottom) scroll.current?.scrollToEnd({ animated: true });
					}}
					contentContainerStyle={{
						paddingHorizontal: 20,
						paddingVertical: 16,
						gap: 24,
						flexGrow: 1,
					}}
				>
					{error ? (
						<Text
							accessibilityRole="alert"
							style={{ ...rowText, flex: 0, fontSize: 13, color: colors.textSecondary }}
						>
							{error}
						</Text>
					) : null}
					{mode === "articles" ? (
						<View style={{ gap: 12 }}>
							{article ? (
								<>
									<Text
										accessibilityRole="header"
										style={{ ...rowText, flex: 0, fontFamily: "Inter_600SemiBold", fontSize: 24 }}
									>
										{article.title}
									</Text>
									<Markdown
										onLinkPress={(url) => /^https?:\/\//i.test(url)}
										style={{
											body: {
												color: colors.textPrimary,
												fontFamily: "Inter_400Regular",
												fontSize: 15,
												lineHeight: 24,
												writingDirection: article.locale === "he" ? "rtl" : "ltr",
												textAlign: article.locale === "he" ? "right" : "left",
											},
											link: { color: accent },
											code_inline: { color: colors.textPrimary, backgroundColor: colors.surfaceElevated },
											fence: { color: colors.textPrimary, backgroundColor: colors.surfaceElevated },
											blockquote: { color: colors.textPrimary, backgroundColor: colors.surfaceElevated },
											table: { borderColor: colors.border },
										}}
									>
										{article.body || ""}
									</Markdown>
									<Text style={{ ...rowText, flex: 0, fontSize: 13, color: colors.textSecondary }}>
										{article.attribution}
									</Text>
									<View style={{ flexDirection: row, marginHorizontal: -12 }}>
										<Pill
											label={t("featureAvailability.readSource")}
											icon={ExternalLink}
											onPress={() => openSource(article.source_url)}
										/>
									</View>
								</>
							) : (
								<>
									<Text
										accessibilityRole="header"
										style={{ ...rowText, flex: 0, fontFamily: "Inter_600SemiBold", fontSize: 26 }}
									>
										{t("featureAvailability.articles")}
									</Text>
									<Text style={{ ...rowText, flex: 0, fontSize: 14, color: colors.textSecondary }}>
										{t("featureAvailability.articleIntro")}
									</Text>
									{articles.map((item) => (
										<Pressable
											key={item.id}
											accessibilityRole="button"
											onPress={() =>
												void run(async () =>
													setArticle(
														await productApi.request<Article>(`/articles/${item.id}`, {
															public: true,
															cache: true,
														}),
													),
												)
											}
											style={({ pressed }) => ({ gap: 2, paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}
										>
											<Text style={{ ...rowText, flex: 0, fontFamily: "Inter_600SemiBold" }}>
												{item.title}
											</Text>
											<Text style={{ ...rowText, flex: 0, fontSize: 12, color: colors.textSecondary }}>
												{item.attribution}
											</Text>
										</Pressable>
									))}
									{nextOffset !== null ? (
										<View style={{ flexDirection: row, marginHorizontal: -12 }}>
											<Pill
												label={t("featureAvailability.moreArticles")}
												disabled={busy}
												onPress={() => void run(() => loadArticles(nextOffset))}
											/>
										</View>
									) : null}
									{articlesLoading && !articles.length ? <Copy>{t("common.loading")}</Copy> : null}
									{!articlesLoading && !articles.length ? (
										<Copy>{t("featureAvailability.noArticles")}</Copy>
									) : null}
									{connect && !capabilities.ai.available ? (
										<View style={{ flexDirection: row, marginHorizontal: -12 }}>
											<Pill label={t("commentaryChat.connectAi")} icon={KeyRound} onPress={connect} />
										</View>
									) : null}
								</>
							)}
						</View>
					) : reply.kind === "opening" ? (
						<Copy>{t("commentaryChat.opening")}</Copy>
					) : (
						<>
							{!thread ? (
								<View style={{ flex: 1, justifyContent: "flex-end", gap: 20 }}>
									<Text
										accessibilityRole="header"
										style={{
											fontFamily: "Manrope_400Regular",
											fontSize: 28,
											lineHeight: 34,
											color: colors.textPrimary,
											textAlign: start,
										}}
									>
										{t("commentaryChat.title")}
									</Text>
									<Suggestions
										label={t("commentaryChat.startersLabel")}
										items={starterQuestions(context, language)}
										onPick={setPrompt}
									/>
								</View>
							) : null}
							{conversation?.messages.map((message, index) =>
								message.role === "user" ? (
									<Question
										key={message.id}
										text={message.content}
										onEdit={
											settled && previous !== null && index === conversation.messages.length - 2
												? () => {
														setEditing(true);
														setPrompt(message.content);
													}
												: undefined
										}
									/>
								) : (
									<Answer
										key={message.id}
										message={message}
										reply={reply}
										onCite={setCitation}
										onRegenerate={
											message === lastAnswer && settled && previous !== null
												? () => void send(previous, true)
												: undefined
										}
									/>
								),
							)}
							{settled && lastAnswer?.role === "assistant" && lastAnswer.state === "complete" ? (
								<Suggestions
									label={t("commentaryChat.followUpsLabel")}
									language={chipLocale(lastAnswer.generation, language)}
									items={followUpQuestions(
										lastAnswer,
										context,
										chipLocale(lastAnswer.generation, language),
									)}
									onPick={(question) => void send(question)}
								/>
							) : null}
							{pending ? <Question text={pending} /> : null}
							{reply.kind === "waiting" ? <Thinking /> : null}
							{draft !== null ? (
								<View accessibilityLiveRegion="polite">
									<AnswerText content={draftMarkdown(draft)} citations={[]} onCite={setCitation} />
								</View>
							) : null}
							{reply.kind === "failed" && reply.failure === "quota" ? (
								<Notice
									title={t("commentaryChat.quotaTitle")}
									message={`${t("commentaryChat.quotaArticles")}${connect ? ` ${t("commentaryChat.quotaConnect")}` : ""}`}
									actions={
										<>
											<Pill label={t("commentaryChat.readArticles")} icon={BookOpen} onPress={showArticles} />
											{connect ? (
												<Pill label={t("commentaryChat.connectAi")} icon={KeyRound} onPress={connect} />
											) : null}
										</>
									}
								/>
							) : null}
							{reply.kind === "failed" && reply.failure !== "quota" ? (
								<Notice
									alert
									message={t(
										reply.failure === "rate_limited"
											? "commentaryChat.rateLimited"
											: "featureAvailability.aiUnavailable",
									)}
									actions={
										<>
											<Pill
												label={t("common.retry")}
												icon={RefreshCw}
												disabled={busy}
												onPress={() => void send(reply.question, !!reply.replace)}
											/>
											{reply.failure === "unavailable" ? (
												<Pill label={t("commentaryChat.readArticles")} icon={BookOpen} onPress={showArticles} />
											) : null}
										</>
									}
								/>
							) : null}
						</>
					)}
				</ScrollView>
				{mode === "chat" && thread && !atBottom ? (
					<Pressable
						accessibilityRole="button"
						accessibilityLabel={t("commentaryChat.jumpToLatest")}
						onPress={() => {
							setAtBottom(true);
							scroll.current?.scrollToEnd({ animated: true });
						}}
						style={{
							alignSelf: "center",
							width: 40,
							height: 40,
							borderRadius: 20,
							alignItems: "center",
							justifyContent: "center",
							marginBottom: 4,
							backgroundColor: colors.background,
							shadowColor: colors.shadowDark,
							shadowOffset: { width: 3, height: 3 },
							shadowOpacity: 0.35,
							shadowRadius: 8,
							elevation: 3,
						}}
					>
						<ArrowDown size={18} color={colors.textSecondary} />
					</Pressable>
				) : null}
				{mode === "chat" ? (
					<Composer
						value={prompt}
						onChange={setPrompt}
						reply={reply}
						placeholder={t(conversation ? "commentaryChat.followUp" : "commentaryChat.placeholder")}
						note={
							connectedProvider
								? t("featureAvailability.providerAi", { provider: connectedProvider.provider })
								: undefined
						}
						editing={editing}
						onCancelEdit={() => {
							setEditing(false);
							setPrompt("");
						}}
						disabled={busy || reply.kind === "opening"}
						onSend={() => void send(prompt, editing)}
						onStop={stop}
					/>
				) : null}
			</KeyboardAvoidingView>
			<Sheet open={sheet === "history"} title={t("commentaryChat.history")} onClose={() => setSheet(null)}>
				<View style={{ flexDirection: row, marginHorizontal: -12 }}>
					<Pill label={t("commentaryChat.newConversation")} icon={Plus} onPress={() => startNew()} />
				</View>
				{items.length ? (
					items.map((item) => (
						<Pressable
							key={item.id}
							accessibilityRole="button"
							accessibilityState={{ selected: item.id === conversation?.id, disabled: busy }}
							disabled={busy}
							onPress={() => open(item.id)}
							style={{
								paddingVertical: 10,
								paddingHorizontal: 12,
								borderRadius: 12,
								backgroundColor: item.id === conversation?.id ? glow : undefined,
							}}
						>
							<Text numberOfLines={1} style={rowText}>
								{item.title || t("commentaryChat.untitled")}
							</Text>
						</Pressable>
					))
				) : (
					<Copy>{t("commentaryChat.noConversations")}</Copy>
				)}
			</Sheet>
			<Sheet open={sheet === "menu"} title={t("commentaryChat.more")} onClose={() => setSheet(null)}>
				{menu.map(({ label, icon: Glyph, onPress, disabled }) => (
					<Pressable
						key={label}
						accessibilityRole="menuitem"
						accessibilityLabel={label}
						disabled={disabled}
						onPress={onPress}
						style={{
							flexDirection: row,
							alignItems: "center",
							gap: 12,
							paddingVertical: 10,
							opacity: disabled ? 0.4 : 1,
						}}
					>
						<Glyph size={18} color={colors.textSecondary} strokeWidth={1.75} />
						<Text style={rowText}>{label}</Text>
					</Pressable>
				))}
			</Sheet>
			{canConnect ? (
				<Sheet open={sheet === "providers"} title={t("commentaryChat.connectAi")} onClose={() => setSheet(null)}>
					<ProviderConnections
						key={accountId || "guest"}
						providers={capabilities.ai.providers}
						connections={connections}
						onConnections={setConnections}
					/>
				</Sheet>
			) : null}
			<SourceSheet citation={citation} onClose={() => setCitation(null)} onOpen={openSource} />
		</SafeAreaView>
	);
}
