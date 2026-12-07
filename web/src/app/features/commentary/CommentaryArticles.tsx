import {
	type ArticleShelf,
	emptyShelf,
	loadArticlePage,
} from "@davar/shared/commentaryRequests";
import type { Article } from "@davar/shared/productContracts";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { type AppLanguage, useTranslation } from "../../hooks/useTranslation";
import { productApi } from "../../services/productApi";
import { focusRing } from "./CommentaryOverlays";

const quietButton = `inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-[var(--accent-deep)] dark:text-[var(--accent)] hover:bg-[var(--muted)] disabled:opacity-40 ${focusRing}`;

export function useArticleShelf(
	run: (action: () => Promise<void>) => Promise<void>,
	active: boolean,
) {
	const [shelf, setShelf] = useState<ArticleShelf>(emptyShelf);
	const [article, setArticle] = useState<Article | null>(null);
	const load = useCallback(
		(offset = 0) => loadArticlePage(productApi, offset, setShelf),
		[],
	);
	useEffect(() => {
		if (active) void run(() => load());
	}, [active, run, load]);
	useEffect(() => {
		if (article) window.scrollTo({ top: 0 });
	}, [article]);
	return { shelf, article, setArticle, load };
}

export function CommentaryArticles({
	language,
	busy,
	run,
	library,
	onBack,
}: {
	language: AppLanguage;
	busy: boolean;
	run: (action: () => Promise<void>) => Promise<void>;
	library: ReturnType<typeof useArticleShelf>;
	onBack?: () => void;
}) {
	const { t } = useTranslation(language);
	const { shelf, article, setArticle, load } = library;
	const Back = language === "he" ? ArrowRight : ArrowLeft;
	const back = article ? () => setArticle(null) : onBack;
	return (
		<div className="mx-auto w-full max-w-[44rem] space-y-6 px-1 pb-16">
			<div className="flex items-center gap-2">
				{back ? (
					<button
						type="button"
						onClick={back}
						className={`-ms-3 ${quietButton}`}
					>
						<Back size={16} aria-hidden="true" />
						{t(
							article
								? "featureAvailability.back"
								: "commentaryChat.backToChat",
						)}
					</button>
				) : null}
			</div>
			{article ? (
				<article className="space-y-5">
					<h2 className="text-[26px] font-semibold leading-tight">
						{article.title}
					</h2>
					<div
						dir={article.locale === "he" ? "rtl" : "ltr"}
						lang={article.locale}
						className="space-y-4 overflow-x-auto text-[15px] leading-7 [&_a]:underline [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_ol]:list-decimal [&_ol]:ps-5 [&_table]:border-collapse [&_td]:border [&_td]:border-[var(--neomorph-border)] [&_td]:p-2 [&_th]:border [&_th]:border-[var(--neomorph-border)] [&_th]:p-2 [&_ul]:list-disc [&_ul]:ps-5"
					>
						<ReactMarkdown
							remarkPlugins={[remarkGfm]}
							components={{
								a: ({ children, href }) => (
									<a href={href} target="_blank" rel="noreferrer">
										{children}
									</a>
								),
							}}
						>
							{article.body || ""}
						</ReactMarkdown>
					</div>
					<p className="text-sm text-[var(--text-secondary)]">
						{article.attribution}
					</p>
					<a
						href={article.source_url}
						target="_blank"
						rel="noreferrer"
						className={`-ms-3 ${quietButton}`}
					>
						<ExternalLink size={15} aria-hidden="true" />
						{t("featureAvailability.readSource")}
					</a>
				</article>
			) : (
				<section aria-labelledby="commentary-articles" className="space-y-2">
					<h2
						id="commentary-articles"
						className="text-[26px] font-semibold leading-tight"
					>
						{t("featureAvailability.articles")}
					</h2>
					<p className="pb-4 text-sm text-[var(--text-secondary)]">
						{t("featureAvailability.articleIntro")}
					</p>
					<ul className="-mx-3">
						{shelf.articles.map((item) => (
							<li key={item.id}>
								<button
									type="button"
									aria-label={`${t("featureAvailability.read")}: ${item.title}`}
									disabled={busy}
									onClick={() =>
										void run(async () =>
											setArticle(
												await productApi.request<Article>(
													`/articles/${item.id}`,
													{ public: true, cache: true },
												),
											),
										)
									}
									className={`w-full rounded-2xl px-3 py-3 text-start hover:bg-[var(--muted)] disabled:opacity-60 ${focusRing}`}
								>
									<span className="block text-[15px] font-semibold">
										{item.title}
									</span>
									<span className="block text-[13px] text-[var(--text-secondary)]">
										{item.attribution}
									</span>
								</button>
							</li>
						))}
					</ul>
					{shelf.nextOffset !== null ? (
						<button
							type="button"
							disabled={busy}
							onClick={() => void run(() => load(shelf.nextOffset ?? 0))}
							className={quietButton}
						>
							{t("featureAvailability.moreArticles")}
						</button>
					) : null}
					{shelf.loading && !shelf.articles.length ? (
						<p role="status" className="text-sm text-[var(--text-secondary)]">
							{t("common.loading")}
						</p>
					) : null}
					{!shelf.loading && !shelf.articles.length ? (
						<p className="text-sm text-[var(--text-secondary)]">
							{t("featureAvailability.noArticles")}
						</p>
					) : null}
				</section>
			)}
		</div>
	);
}
