import { useCallback, useEffect, useRef, useState } from "react";
import Markdown from "react-native-markdown-display";
import {
	AccessibilityInfo,
	KeyboardAvoidingView,
	Linking,
	Platform,
	Pressable,
	ScrollView,
	Text,
	TextInput,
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
	ArrowUp,
	BookOpen,
	Crown,
	History,
	Lock,
	Plus,
	ScrollText,
	Sparkles,
	Square,
	User,
} from "lucide-react-native";
import type {
	Article,
	Conversation,
	ProviderConnection,
} from "@davar/shared/productContracts";
import {
	awaiting,
	chatFailure,
	type ConversationSummary,
	conversationSummaries,
	pendingQuestion,
	replyInProgress,
	retryQuestion,
	starterQuestions,
} from "@davar/shared/commentaryChat";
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
import { Action, Card, Copy, Page, useProductStyle } from "../product/ui";
import {
	AccessBadge,
	Answer,
	FailureNotice,
	QuotaNotice,
	StarterRow,
	Typing,
	UserBubble,
	useChat,
} from "./CommentaryChat";
const starterIcons: Record<string, typeof BookOpen> = {
	"commentaryChat.starters.sonOfMan": ScrollText,
	"commentaryChat.starters.sonOfGod": Crown,
	"commentaryChat.starters.father": User,
	"commentaryChat.starters.faith": Sparkles,
};
function newRequestId() {
	return `request_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}
export default function CommentaryRoute() {
	const { capabilities } = useProductCapabilities();
	const { t } = useTranslation();
	if (!destinationOpen(capabilities, "commentary")) {
		return (
			<Page title={t("tabs.commentary")}>
				<Copy>{t("featureAvailability.commentaryUnavailable")}</Copy>
			</Page>
		);
	}
	return <CommentaryScreen />;
}

function CommentaryScreen() {
	const { capabilities, ready } = useProductCapabilities();
	const { t } = useTranslation();
	const language = useAppStore((state: AppState) => state.language);
	const canConnect =
		capabilities.flags.ai_provider_connections &&
		capabilities.ai.providers.length > 0;
	const account = useSession((s) => s.account);
	const accountId = account?.id;
	const context = useCommentaryContext((s) => s.context);
	const { colors, rtl } = useProductStyle();
	const insets = useSafeAreaInsets();
	const dark = colors.background === "#3C3836";
	const accent = dark ? colors.primaryLight : colors.primaryDeep;
	const [selectedMode, setMode] = useState<"chat" | "articles">("chat");
	const mode = capabilities.ai.available ? selectedMode : "articles";
	const [articles, setArticles] = useState<Article[]>([]);
	const [articlesLoading, setArticlesLoading] = useState(true);
	const [nextOffset, setNextOffset] = useState<number | null>(null);
	const [article, setArticle] = useState<Article | null>(null);
	const chat = useChat();
	const { conversation, reply } = chat.state;
	const [history, setHistory] = useState<ConversationSummary[]>([]);
	const [showHistory, setShowHistory] = useState(false);
	const [prompt, setPrompt] = useState("");
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [atBottom, setAtBottom] = useState(true);
	const [connections, setConnections] = useState<ProviderConnection[]>([]);
	const [connect, setConnect] = useState(false);
	const connectedProvider = connections.find((c) =>
		capabilities.ai.providers.includes(c.provider),
	);
	const owner = useRef(accountId);
	const scroll = useRef<ScrollView>(null);
	const pending = pendingQuestion(reply);
	const inProgress = replyInProgress(reply);
	const { dispatch } = chat;
	useEffect(() => {
		if (article) scroll.current?.scrollTo({ y: 0, animated: false });
	}, [article]);
	useEffect(() => {
		if (owner.current && owner.current !== accountId) {
			dispatch({ type: "cleared" });
			setPrompt("");
		}
		owner.current = accountId;
		setHistory([]);
		setConnections([]);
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
	}, [accountId, canConnect, dispatch]);
	const loadArticles = useCallback(async (offset = 0) => {
		setArticlesLoading(true);
		try {
			const result = await productApi.request<{
				articles: Article[];
				next_offset?: number | null;
			}>(`/articles${offset ? `?offset=${offset}` : ""}`, {
				public: true,
				cache: true,
			});
			setArticles((previous) =>
				offset ? [...previous, ...result.articles] : result.articles,
			);
			setNextOffset(result.next_offset ?? null);
		} finally {
			setArticlesLoading(false);
		}
	}, []);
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
			setError(e instanceof Error ? e.message : "Unavailable");
		} finally {
			setBusy(false);
		}
	}
	function open(id: string) {
		setShowHistory(false);
		setAtBottom(true);
		dispatch({ type: "opening", conversationId: id });
		void run(async () => {
			try {
				dispatch({
					type: "opened",
					conversation: await productApi.request<Conversation>(
						`/conversations/${id}`,
						{ cache: true },
					),
				});
			} catch (e) {
				dispatch({ type: "stopped" });
				throw e;
			}
		});
	}
	async function send(question: string) {
		const content = question.trim();
		if (!content || replyInProgress(chat.latest().reply)) return;
		const requestId = newRequestId();
		const conversationId = chat.latest().conversation?.id;
		dispatch({ type: "sent", requestId, question: content });
		setPrompt("");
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
			const id =
				conversationId ||
				(
					await productApi.request<{ id: string }>("/conversations", {
						method: "POST",
						body: { title: content.slice(0, 80) },
					})
				).id;
			await productApi.request(`/conversations/${id}/messages`, {
				method: "POST",
				body: { content, context, request_id: requestId, locale: language },
			});
			const answered = await productApi.request<Conversation>(
				`/conversations/${id}`,
			);
			if (!awaiting(chat.latest(), requestId)) return;
			dispatch({ type: "answered", requestId, conversation: answered });
			AccessibilityInfo.announceForAccessibility(t("commentaryChat.replied"));
			useCommentaryContext.getState().setContext(null);
			await useSession.getState().refresh();
		} catch (e) {
			if (!awaiting(chat.latest(), requestId)) return;
			const failure = chatFailure(e);
			dispatch({ type: "failed", requestId, failure });
			if (failure !== "unavailable") return;
			setMode("articles");
			setError(t("featureAvailability.aiUnavailable"));
			void capabilitiesStore.refresh();
		}
	}
	function stop() {
		if (reply.kind === "waiting" && !prompt.trim()) setPrompt(reply.question);
		dispatch({ type: "stopped" });
	}
	const needsConnection = !capabilities.ai.available;
	const items =
		conversation && !history.some(({ id }) => id === conversation.id)
			? [{ id: conversation.id, title: conversation.title }, ...history]
			: history;
	const lastAnswer = conversation?.messages.at(-1);
	const thread = !!conversation || !!pending;
	const BackIcon = rtl ? ArrowRight : ArrowLeft;

	function icon(label: string, Icon: typeof BookOpen, action: () => void) {
		return (
			<Pressable
				accessibilityRole="button"
				accessibilityLabel={label}
				onPress={action}
				style={{
					width: 44,
					height: 44,
					alignItems: "center",
					justifyContent: "center",
				}}
			>
				<Icon size={20} color={colors.textSecondary} strokeWidth={1.7} />
			</Pressable>
		);
	}
	return (
		<SafeAreaView
			edges={["top"]}
			style={{
				flex: 1,
				backgroundColor: colors.background,
				// KeyboardAvoidingView controls its own bottom padding on iOS.
				paddingBottom: getNavigationDockContentPadding(insets.bottom),
			}}
		>
			<KeyboardAvoidingView
				behavior={Platform.OS === "ios" ? "padding" : undefined}
				style={{ flex: 1 }}
			>
				<View
					style={{
						paddingHorizontal: 16,
						flexDirection: rtl ? "row-reverse" : "row",
						alignItems: "center",
						justifyContent:
							thread || mode === "articles" ? "space-between" : "flex-end",
					}}
				>
					{capabilities.ai.available && (thread || mode === "articles")
						? icon(t("commentaryChat.backToChat"), BackIcon, () => {
								dispatch({ type: "cleared" });
								setMode("chat");
								setArticle(null);
							})
						: null}
					{conversation && mode === "chat" ? (
						<Text
							numberOfLines={1}
							style={{
								flex: 1,
								fontFamily: "Inter_600SemiBold",
								fontSize: 15,
								color: colors.textPrimary,
								textAlign: "center",
							}}
						>
							{conversation.title}
						</Text>
					) : null}
					<View style={{ flexDirection: rtl ? "row-reverse" : "row", gap: 4 }}>
						{icon(t("featureAvailability.articles"), BookOpen, () => {
							setMode("articles");
							setArticle(null);
						})}
						{capabilities.ai.available &&
							icon(t("commentaryChat.historyLabel"), History, () =>
								setShowHistory(!showHistory),
							)}
						{account && capabilities.ai.available
							? icon(t("commentaryChat.newConversation"), Plus, () => {
									dispatch({ type: "cleared" });
									setShowHistory(false);
									setConnect(false);
								})
							: null}
					</View>
				</View>
				<ScrollView
					ref={scroll}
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
					contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
				>
					{error ? (
						<Text
							accessibilityRole="alert"
							style={{
								color: colors.textSecondary,
								fontFamily: "Inter_400Regular",
							}}
						>
							{error}
						</Text>
					) : null}
					{capabilities.ai.available && showHistory ? (
						<>
							{items.length ? (
								items.map((item) => (
									<Action
										key={item.id}
										label={item.title || t("commentaryChat.untitled")}
										disabled={busy}
										onPress={() => open(item.id)}
									/>
								))
							) : (
								<Copy>{t("commentaryChat.noConversations")}</Copy>
							)}
						</>
					) : null}
					{mode === "articles" ? (
						<>
							<Text
								style={{
									fontFamily: "Manrope_600SemiBold",
									fontSize: 28,
									color: colors.textPrimary,
								}}
							>
								{t("featureAvailability.articles")}
							</Text>
							{!capabilities.ai.available && (
								<Copy>{t("featureAvailability.articleIntro")}</Copy>
							)}
							{article ? (
								<>
									<Copy>{article.title}</Copy>
									<Markdown
										onLinkPress={(url) => /^https?:\/\//i.test(url)}
										style={{
											body: {
												color: colors.textPrimary,
												fontFamily: "Inter_400Regular",
												fontSize: 14,
												lineHeight: 22,
												writingDirection:
													article.locale === "he" ? "rtl" : "ltr",
												textAlign: article.locale === "he" ? "right" : "left",
											},
											link: { color: accent },
											code_inline: {
												color: colors.textPrimary,
												backgroundColor: colors.surfaceElevated,
											},
											fence: {
												color: colors.textPrimary,
												backgroundColor: colors.surfaceElevated,
											},
											blockquote: {
												color: colors.textPrimary,
												backgroundColor: colors.surfaceElevated,
											},
											table: { borderColor: colors.border },
										}}
									>
										{article.body || ""}
									</Markdown>
									<Copy>{article.attribution}</Copy>
									<Action
										label={t("featureAvailability.back")}
										onPress={() => setArticle(null)}
									/>
									<Action
										label={t("featureAvailability.readSource")}
										onPress={() => void Linking.openURL(article.source_url)}
									/>
								</>
							) : (
								articles.map((item) => (
									<Pressable
										key={item.id}
										onPress={() =>
											void run(async () =>
												setArticle(
													await productApi.request<Article>(
														`/articles/${item.id}`,
														{ public: true, cache: true },
													),
												),
											)
										}
										style={{
											paddingVertical: 18,
											borderBottomWidth: 1,
											borderColor: colors.border,
										}}
									>
										<Copy>{item.title}</Copy>
										<Text style={{ fontSize: 12, color: colors.textSecondary }}>
											{item.attribution}
										</Text>
									</Pressable>
								))
							)}
							{!article && nextOffset !== null && (
								<Action
									label={t("featureAvailability.moreArticles")}
									disabled={busy}
									onPress={() => void run(() => loadArticles(nextOffset))}
								/>
							)}
							{articlesLoading && !articles.length && (
								<Copy>{t("common.loading")}</Copy>
							)}
							{!articlesLoading && !articles.length && !article ? (
								<Copy>{t("featureAvailability.noArticles")}</Copy>
							) : null}
						</>
					) : (
						<>
							{context ? (
								<Card>
									<Copy>
										{context.reference.book_id} {context.reference.chapter}:
										{context.reference.verse} · {context.edition_id}
									</Copy>
									{context.selected_text ? (
										<Copy>{context.selected_text}</Copy>
									) : null}
									<Action
										label={t("commentaryChat.clearContext")}
										onPress={() =>
											useCommentaryContext.getState().setContext(null)
										}
									/>
								</Card>
							) : null}
							{reply.kind === "opening" ? (
								<Copy>{t("commentaryChat.opening")}</Copy>
							) : null}
							{reply.kind !== "opening" &&
								conversation?.messages.map((message) =>
									message.role === "user" ? (
										<UserBubble key={message.id} text={message.content} />
									) : (
										<Answer
											key={message.id}
											message={message}
											reply={reply}
											onRetry={
												message === lastAnswer && !pending
													? () => {
															const question = retryQuestion(
																conversation,
																message.id,
															);
															if (question) void send(question);
														}
													: undefined
											}
										/>
									),
								)}
							{pending ? <UserBubble text={pending} /> : null}
							{reply.kind === "waiting" ? <Typing /> : null}
							{reply.kind === "failed" && reply.failure === "quota" ? (
								<QuotaNotice
									onReadArticles={() => {
										setMode("articles");
										setArticle(null);
									}}
									onConnect={canConnect ? () => setConnect(true) : undefined}
								/>
							) : null}
							{reply.kind === "failed" && reply.failure !== "quota" ? (
								<FailureNotice
									message={t(
										reply.failure === "rate_limited"
											? "commentaryChat.rateLimited"
											: "featureAvailability.aiUnavailable",
									)}
									disabled={busy}
									onRetry={() => void send(reply.question)}
								/>
							) : null}
							{!thread &&
							reply.kind !== "opening" &&
							!needsConnection &&
							!connect ? (
								<>
									<Text
										accessibilityRole="header"
										style={{
											fontFamily: "Manrope_600SemiBold",
											fontSize: 28,
											lineHeight: 34,
											color: colors.textPrimary,
											textAlign: rtl ? "right" : "left",
										}}
									>
										{t("commentaryChat.title")}
									</Text>
									<AccessBadge
										label={
											connectedProvider
												? t("featureAvailability.providerAi", {
														provider: connectedProvider.provider,
													})
												: t("featureAvailability.sharedAi")
										}
									/>
									{starterQuestions(context, language).map(({ key, params }) => (
										<StarterRow
											key={key}
											label={t(key, params)}
											icon={starterIcons[key]}
											onPress={() => setPrompt(t(key, params))}
										/>
									))}
								</>
							) : null}
							{conversation ? (
								<View style={{ gap: 8 }}>
									<Action
										label={t("commentaryChat.resetMemory")}
										disabled={busy}
										onPress={() =>
											void run(async () => {
												await productApi.request(
													`/conversations/${conversation.id}/memory`,
													{ method: "DELETE" },
												);
											})
										}
									/>
									<Action
										label={t("commentaryChat.deleteConversation")}
										disabled={busy || inProgress}
										onPress={() =>
											void run(async () => {
												await productApi.request(
													`/conversations/${conversation.id}`,
													{ method: "DELETE" },
												);
												dispatch({ type: "cleared" });
												setHistory(
													history.filter((h) => h.id !== conversation.id),
												);
											})
										}
									/>
								</View>
							) : null}
							{canConnect && account?.providers.length ? (
								<Action
									label={t("featureAvailability.manageProviders")}
									onPress={() => setConnect(!connect)}
								/>
							) : null}
						</>
					)}
					{canConnect && mode === "articles" && (
						<Action
							label={t("featureAvailability.connectProvider")}
							onPress={() => setConnect(!connect)}
						/>
					)}
					{canConnect && connect && (
						<ProviderConnections
							key={accountId || "guest"}
							providers={capabilities.ai.providers}
							connections={connections}
							onConnections={setConnections}
						/>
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
							flexDirection: rtl ? "row-reverse" : "row",
							alignItems: "center",
							gap: 6,
							marginBottom: 8,
							paddingVertical: 8,
							paddingHorizontal: 14,
							borderRadius: 999,
							borderWidth: 1,
							borderColor: colors.border,
							backgroundColor: colors.surfaceElevated,
						}}
					>
						<ArrowDown size={16} color={accent} />
						<Text
							style={{
								fontFamily: "Inter_600SemiBold",
								fontSize: 13,
								color: accent,
							}}
						>
							{t("commentaryChat.jumpToLatest")}
						</Text>
					</Pressable>
				) : null}
				{mode === "chat" ? (
					<View
						style={{
							flexDirection: rtl ? "row-reverse" : "row",
							gap: 8,
							padding: 12,
							borderTopWidth: 1,
							borderColor: colors.border,
							alignItems: "center",
						}}
					>
						<TextInput
							accessibilityLabel={t("commentaryChat.composerLabel")}
							placeholder={t(
								needsConnection
									? "commentaryChat.locked"
									: conversation
										? "commentaryChat.followUp"
										: "commentaryChat.placeholder",
							)}
							placeholderTextColor={colors.textSecondary}
							value={prompt}
							onChangeText={setPrompt}
							multiline
							style={{
								flex: 1,
								maxHeight: 120,
								minHeight: 44,
								paddingHorizontal: 14,
								paddingVertical: 12,
								borderRadius: 24,
								backgroundColor: colors.surfaceElevated,
								color: colors.textPrimary,
								fontFamily: "Inter_400Regular",
								fontSize: 14,
								textAlign: rtl ? "right" : "left",
							}}
						/>
						<Pressable
							accessibilityRole="button"
							accessibilityLabel={t(
								inProgress ? "commentaryChat.stop" : "commentaryChat.send",
							)}
							disabled={
								!inProgress &&
								(busy ||
									!prompt.trim() ||
									needsConnection ||
									reply.kind === "opening")
							}
							onPress={inProgress ? stop : () => void send(prompt)}
							style={{
								width: 44,
								height: 44,
								borderRadius: 22,
								backgroundColor: needsConnection
									? colors.surfaceElevated
									: colors.primary,
								alignItems: "center",
								justifyContent: "center",
								opacity: !inProgress && (busy || !prompt.trim()) ? 0.5 : 1,
							}}
						>
							{needsConnection ? (
								<Lock size={18} color={colors.textSecondary} />
							) : inProgress ? (
								<Square size={16} color="#FFFFFF" fill="#FFFFFF" />
							) : (
								<ArrowUp size={20} color="#FFFFFF" />
							)}
						</Pressable>
					</View>
				) : capabilities.ai.available ? (
					<View style={{ position: "absolute", right: 20, bottom: 12 }}>
						{icon(t("featureAvailability.returnAi"), BackIcon, () =>
							setMode("chat"),
						)}
					</View>
				) : null}
			</KeyboardAvoidingView>
		</SafeAreaView>
	);
}
