import type { ChatEvent } from "./commentaryChat";
import type { ProductClient } from "./productClient";
import type {
	Article,
	CommentaryContext,
	Conversation,
} from "./productContracts";

export type ArticleShelf = {
	articles: Article[];
	nextOffset: number | null;
	loading: boolean;
};

export const emptyShelf: ArticleShelf = {
	articles: [],
	nextOffset: null,
	loading: true,
};

export async function loadArticlePage(
	client: ProductClient,
	offset: number,
	update: (change: (shelf: ArticleShelf) => ArticleShelf) => void,
): Promise<void> {
	update((shelf) => ({ ...shelf, loading: true }));
	try {
		const page = await client.request<{
			articles: Article[];
			next_offset?: number | null;
		}>(`/articles${offset ? `?offset=${offset}` : ""}`, {
			public: true,
			cache: true,
		});
		update((shelf) => ({
			...shelf,
			articles: offset ? [...shelf.articles, ...page.articles] : page.articles,
			nextOffset: page.next_offset ?? null,
		}));
	} finally {
		update((shelf) => ({ ...shelf, loading: false }));
	}
}

export type Question = {
	conversationId?: string;
	content: string;
	context?: CommentaryContext | null;
	requestId: string;
	locale: string;
	replaceLast?: boolean;
};

export async function askQuestion(
	client: ProductClient,
	{ conversationId, content, context, requestId, locale, replaceLast }: Question,
	onText: (text: string) => void,
	signal?: AbortSignal,
): Promise<Conversation> {
	const id =
		conversationId ||
		(
			await client.request<{ id: string }>("/conversations", {
				method: "POST",
				body: { title: content.slice(0, 80) },
			})
		).id;
	await client.stream(
		`/conversations/${id}/messages`,
		{
			content,
			context,
			request_id: requestId,
			locale,
			...(replaceLast ? { replace_last: true } : {}),
		},
		({ event, data }) => {
			if (event === "delta") onText((data as { text: string }).text);
		},
		signal,
	);
	return client.request<Conversation>(`/conversations/${id}`);
}

export async function openConversation(
	client: ProductClient,
	dispatch: (event: ChatEvent) => void,
	id: string,
	options?: { cache: boolean },
): Promise<void> {
	try {
		dispatch({
			type: "opened",
			conversation: await client.request<Conversation>(
				`/conversations/${id}`,
				options,
			),
		});
	} catch (error) {
		dispatch({ type: "stopped" });
		throw error;
	}
}
