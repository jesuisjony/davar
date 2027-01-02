import type { DetailBlock, WordEntry } from "@davar/shared/wordEntry";
import {
	wordEntryPreview,
	visibleDetail,
} from "@davar/shared/wordEntryPreview";
import { orderedSenses, prefixMeanings } from "@davar/shared/wordSenses";
import { loadLxx, lxxHeading } from "@davar/shared/lxx";
import { fetchJson } from "../../services/staticDataFetch";
import { useBookGlosses } from "./useInterlinear";
import { occurrenceGloss } from "@davar/shared/interlinear";
import {
	formatDefinitionMeaningForDisplay,
	formatDerivationForDisplay,
} from "@davar/shared/definitionMeanings";
import type { VerseRef } from "@davar/shared/contextualRelationships";
import { formatVerseRef } from "@davar/shared/formatVerseRef";
import { getInstanceCounts } from "@davar/shared/instanceCounts";
import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "../../hooks/useTranslation";
import { ContextualRelatedSection } from "./ContextualRelatedSection";
import {
	getPrefixSegments,
	normalizeHebrew,
	normalizeHebrewDisplay,
	removeMaqafForDisplay,
	removeSofPasukForDisplay,
	stripNikud,
	stripCantillation,
	stripMeteg,
} from "../../utils/hebrew";

interface WordInstance {
	verse: string;
	text: string;
}

interface WordCardProps {
	readingMode?: "interlinear" | "normal";
	wordEntry?: WordEntry;
	morph?: string;
	word: string;
	sourceLanguage?: "hebrew" | "greek";
	wordFromVerse?: string;
	wordIndex?: number;
	strongNumber?: string;
	qumranWord?: string;
	qumranStrong?: string;
	qumranTransliteration?: string;
	qumranMeanings?: string[];
	qumranRoot?: string;
	qumranRootTransliteration?: string;
	qumranRootMeaning?: string;
	qumranRootStrongNumber?: string;
	qumranCommentary?: string;
	hasQumranVariant?: boolean;
	showQumran?: boolean;
	transliteration?: string;
	meanings: string[];

	senseMeanings?: string[];
	/** Fuller lexicon essays (under More). */
	fullerMeanings?: string[];
	/** Study / detail commentary (under More). */
	studyMeanings?: string[];
	/** @deprecated Prefer sense/fuller/study; kept for older callers. */
	secondaryMeanings?: string[];
	derivation?: string;
	root?: string;
	rootTransliteration?: string;
	rootMeaning?: string;
	rootStrongNumber?: string;
	prefixes?: string[];
	language?: "en" | "es" | "he" | "fr";
	instances: WordInstance[];
	onInstanceClick: (verse: string) => void;
	isLoading?: boolean;
	isQumranLoading?: boolean;
	showNikud?: boolean;
	onClose?: () => void;
	tabResetKey?: number;
	isBesorah?: boolean;
	verse?: VerseRef | null;
	rawStrong?: string | null;
}

interface PrefixEntry {
	id: string;
	main_form?: string;
	type?: string;
	transliteration_en?: string;
	transliteration_es?: string;
	meanings?: Record<string, string[]>;
	forms?: string[];
	notes?: Record<string, string>;
}

let prefixesPromise: Promise<Record<string, PrefixEntry>> | null = null;

const loadPrefixesData = async (): Promise<Record<string, PrefixEntry>> => {
	if (!prefixesPromise) {
		prefixesPromise = fetch("/data/prefixes.json", {
			cache: "force-cache",
		}).then(async (response) => {
			if (!response.ok) {
				throw new Error("Failed to load prefixes data");
			}
			return response.json() as Promise<Record<string, PrefixEntry>>;
		});
	}

	return prefixesPromise;
};

const EMPTY_MEANINGS: string[] = [];

function detailItemsFor(
	blocks: Pick<DetailBlock, "title" | "paragraphs" | "kind">[],
) {
	const counts = new Map<string, number>();
	return blocks.flatMap(({ title, paragraphs, kind }) => {
		const text = [title, ...paragraphs].filter(Boolean).join("\n\n").trim();
		if (!text) return [];
		const occurrence = (counts.get(text) ?? 0) + 1;
		counts.set(text, occurrence);
		return [{ key: `${text}-${occurrence}`, text, kind }];
	});
}

function DetailText({
	text,
	more,
	less,
}: {
	text: string;
	more: string;
	less: string;
}) {
	const [expanded, setExpanded] = useState(false);
	const preview = visibleDetail(text, false);
	return (
		<div className="space-y-2">
			<p
				dir="auto"
				className="whitespace-pre-wrap text-start text-[15px] leading-relaxed"
			>
				{expanded ? text : preview}
			</p>
			{preview !== text && (
				<button
					type="button"
					className="text-sm text-[var(--accent)]"
					aria-expanded={expanded}
					onClick={() => setExpanded(!expanded)}
				>
					{expanded ? less : more}
				</button>
			)}
		</div>
	);
}

const fetchLxx = <T,>(path: string) => fetchJson<T>(`/data/${path}`);

function LxxSection({
	book,
	strong,
	language,
}: {
	book: string;
	strong: string;
	language: string;
}) {
	const [entries, setEntries] = useState<Awaited<ReturnType<typeof loadLxx>>>(
		[],
	);

	useEffect(() => {
		let current = true;
		loadLxx(book, strong, language, fetchLxx).then((rows) => {
			if (current) setEntries(rows);
		});
		return () => {
			current = false;
		};
	}, [book, strong, language]);

	if (!entries.length) return null;

	return (
		<section className="space-y-3">
			<h3 className="text-[11px] font-bold tracking-[0.15em] uppercase text-[var(--text-secondary)]">
				{lxxHeading(language)}
			</h3>
			<ul className="space-y-2">
				{entries.map(({ id, lemma, transliteration, gloss, count }) => (
					<li
						key={id}
						className="flex flex-wrap items-baseline justify-center gap-x-2 rounded-xl bg-[var(--surface-elevated)] px-3 py-1 text-sm"
					>
						<bdi
							dir="rtl"
							lang="he"
							className="font-['Cardo'] text-2xl text-[var(--text-hebrew)]"
						>
							{lemma}
						</bdi>
						<bdi className="text-xs text-[var(--text-secondary)]">{id}</bdi>
						<bdi>{transliteration}</bdi>
						<bdi>{gloss}</bdi>
						<bdi
							dir="ltr"
							className="tabular-nums text-[var(--text-secondary)]"
						>
							×{count}
						</bdi>
					</li>
				))}
			</ul>
		</section>
	);
}

export function WordCard(props: WordCardProps) {
	const key = JSON.stringify([
		props.tabResetKey,
		props.readingMode,
		props.strongNumber,
		props.word,
		props.language,
		props.showQumran && props.hasQumranVariant,
	]);
	return <WordCardContent key={key} {...props} />;
}

function WordCardContent({
	readingMode = "normal",
	wordEntry,
	morph,
	word,
	sourceLanguage = "hebrew",
	wordFromVerse,
	wordIndex,
	strongNumber,
	qumranWord,
	qumranStrong,
	qumranMeanings = [],
	qumranRoot,
	qumranRootTransliteration,
	qumranRootMeaning,
	qumranTransliteration,
	qumranRootStrongNumber,
	qumranCommentary,
	hasQumranVariant = false,
	showQumran = false,
	transliteration,
	meanings,
	senseMeanings = [],
	fullerMeanings = [],
	studyMeanings = [],
	secondaryMeanings = [],
	derivation,
	root,
	rootTransliteration,
	rootMeaning,
	rootStrongNumber,
	prefixes,
	language = "en",
	instances,
	onInstanceClick,
	isLoading = false,
	isQumranLoading = false,
	showNikud = true,
	onClose,
	isBesorah = false,
	verse = null,
	rawStrong,
}: WordCardProps) {
	const interlinear =
		readingMode === "interlinear" && (!isBesorah || sourceLanguage === "greek");
	const { t, isRTL } = useTranslation(language);
	const instanceCounts = getInstanceCounts(strongNumber);
	const [activeTab, setActiveTab] = useState<
		"masoretic" | "qumran" | "instances"
	>(showQumran && hasQumranVariant ? "qumran" : "masoretic");
	const [showAllSenses, setShowAllSenses] = useState(false);
	const isTransitioning = false;
	const resolvedSenseMeanings =
		senseMeanings.length > 0 ? senseMeanings : EMPTY_MEANINGS;
	const resolvedFullerMeanings =
		fullerMeanings.length > 0 ? fullerMeanings : EMPTY_MEANINGS;
	const resolvedStudyMeanings =
		studyMeanings.length > 0
			? studyMeanings
			: secondaryMeanings.length > 0 &&
					senseMeanings.length === 0 &&
					fullerMeanings.length === 0
				? secondaryMeanings
				: EMPTY_MEANINGS;
	const [displayedData, setDisplayedData] = useState({
		word,
		wordFromVerse,
		transliteration,
		meanings,
		senseMeanings: resolvedSenseMeanings,
		fullerMeanings: resolvedFullerMeanings,
		studyMeanings: resolvedStudyMeanings,
		root,
		rootTransliteration,
		rootMeaning,
		prefixes,
		instances,
		qumranWord,
		qumranStrong,
		qumranTransliteration,
		qumranMeanings,
		qumranRoot,
		qumranRootTransliteration,
		qumranRootMeaning,
		qumranCommentary,
	});
	const headerWord =
		activeTab === "qumran" && displayedData.qumranWord
			? displayedData.qumranWord
			: displayedData.word;
	let displayWord =
		activeTab === "qumran"
			? removeMaqafForDisplay(
					normalizeHebrewDisplay(
						stripNikud(
							stripMeteg(
								stripCantillation(headerWord.replace(/[\u05BE-]/g, " ")),
							),
						),
					),
				)
			: showNikud
				? removeMaqafForDisplay(
						normalizeHebrewDisplay(stripMeteg(stripCantillation(headerWord))),
					)
				: removeMaqafForDisplay(
						normalizeHebrewDisplay(normalizeHebrew(headerWord)),
					);
	if (isBesorah) {
		displayWord = removeSofPasukForDisplay(displayWord);
	}
	const [prefixEntries, setPrefixEntries] = useState<
		Record<string, PrefixEntry | null>
	>({});

	const context = useBookGlosses(
		!interlinear || wordIndex === undefined || language === "he"
			? undefined
			: verse?.book_id,
	);
	const occurrence =
		verse && wordIndex !== undefined
			? context?.[`${verse.chapter}:${verse.verse}`]?.[wordIndex]
			: undefined;
	const contextualGloss = occurrenceGloss(occurrence, language);
	const dictionary = [
		...displayedData.meanings,
		...displayedData.senseMeanings,
	];
	const {
		senses,
		matched,
		hasMoreSenses,
		longDefinitions,
		morphology,
		gloss: previewGloss,
		word: entry,
		remaining,
		labels,
		properName,
	} = wordEntryPreview(
		isLoading ? undefined : wordEntry,
		{
			language,
			morph,
			surface: word,
			transliteration,
			contextual: contextualGloss ?? undefined,
		},
		dictionary,
		showAllSenses,
		interlinear ? "interlinear" : "normal",
	);
	const formatMeaning = (text: string) =>
		formatDefinitionMeaningForDisplay(stripMeteg(stripCantillation(text)));

	const [expandDetail, setExpandDetail] = useState(false);
	const derivationText = entry ? entry.derivation?.text : derivation?.trim();
	const detailItems = detailItemsFor(
		entry
			? entry.detail
			: [
					...orderedSenses([
						...longDefinitions,
						...displayedData.fullerMeanings,
					]).map((text) => ({
						kind: "fuller" as const,
						paragraphs: [formatMeaning(text)],
					})),
					...displayedData.studyMeanings.map((text) => ({
						kind: "study" as const,
						paragraphs: [formatMeaning(text)],
					})),
				],
	);

	const prefixItems = useMemo(() => {
		const counts = new Map<string, number>();
		return (displayedData.prefixes ?? []).map((prefixId) => {
			const occurrence = (counts.get(prefixId) ?? 0) + 1;
			counts.set(prefixId, occurrence);
			return { key: `prefix-${prefixId}-${occurrence}`, value: prefixId };
		});
	}, [displayedData.prefixes]);

	const instanceItems = useMemo(() => {
		const counts = new Map<string, number>();
		return displayedData.instances.map((instance) => {
			const token = `${instance.verse}:${instance.text}`;
			const occurrence = (counts.get(token) ?? 0) + 1;
			counts.set(token, occurrence);
			return {
				key: `instance-${instance.verse}-${instance.text}-${occurrence}`,
				value: instance,
			};
		});
	}, [displayedData.instances]);

	const prefixSegments = useMemo(() => {
		if (!displayedData.wordFromVerse || !displayedData.prefixes?.length) {
			return { prefixes: [], root: displayedData.wordFromVerse ?? "" };
		}
		let displayBase = normalizeHebrewDisplay(
			stripMeteg(stripCantillation(displayedData.wordFromVerse)),
		);
		if (!showNikud) {
			displayBase = normalizeHebrew(displayBase);
		}
		if (isBesorah) {
			displayBase = removeSofPasukForDisplay(displayBase);
		}
		return getPrefixSegments(displayBase, displayedData.prefixes);
	}, [
		displayedData.prefixes,
		displayedData.wordFromVerse,
		isBesorah,
		showNikud,
	]);

	const hasRootInfo = Boolean(
		displayedData.root ||
			displayedData.rootTransliteration ||
			displayedData.rootMeaning ||
			rootStrongNumber,
	);
	const showRoot =
		!interlinear &&
		(hasRootInfo || (sourceLanguage !== "greek" && !derivation));
	const hasQumranRootInfo = Boolean(
		displayedData.qumranRoot ||
			displayedData.qumranRootTransliteration ||
			displayedData.qumranRootMeaning ||
			qumranRootStrongNumber,
	);
	const showQumranTab = hasQumranVariant;
	const isQumranTab = showQumranTab && activeTab === "qumran";
	const activeStrongNumber = isQumranTab
		? displayedData.qumranStrong
		: (strongNumber ?? entry?.strong);
	const qumranSenses = isQumranTab
		? orderedSenses(displayedData.qumranMeanings ?? [])
		: [];
	const masoreticTransliteration =
		displayedData.transliteration ?? entry?.transliteration;
	const activeTransliteration = isQumranTab
		? (displayedData.qumranTransliteration ??
			(activeStrongNumber && activeStrongNumber === strongNumber
				? masoreticTransliteration
				: undefined))
		: masoreticTransliteration;
	const compactHeader = interlinear && !isQumranTab;
	const lemma =
		entry?.lemma &&
		(showNikud || sourceLanguage === "greek"
			? entry.lemma
			: normalizeHebrew(entry.lemma));
	const qumranTextColor = "var(--qumran-text)";
	const qumranFontFamily = "'DeadSeaScrolls-Regular', 'Cardo', serif";
	const masoreticWordFontSizePx = 64;
	const masoreticWordFontSize = `${masoreticWordFontSizePx}px`;
	const qumranWordFontSize = `${Math.round(masoreticWordFontSizePx * 1.5)}px`;
	const hasMultiWordDisplay = /\s/.test(displayWord);

	useEffect(() => {
		const loadPrefixEntries = async () => {
			if (!displayedData.prefixes?.length) {
				setPrefixEntries({});
				return;
			}

			try {
				const allPrefixes = await loadPrefixesData();
				const entries = Object.fromEntries(
					displayedData.prefixes.map((prefixId) => [
						prefixId,
						allPrefixes[prefixId] ?? null,
					]),
				) as Record<string, PrefixEntry | null>;
				setPrefixEntries(entries);
			} catch {
				setPrefixEntries({});
			}
		};

		loadPrefixEntries();
	}, [displayedData.prefixes]);

	useEffect(() => {
		const identityChanged =
			displayedData.word !== word ||
			displayedData.wordFromVerse !== wordFromVerse ||
			displayedData.transliteration !== transliteration ||
			(displayedData.prefixes ?? []).join("|") !== (prefixes ?? []).join("|");
		const enrichmentChanged =
			displayedData.root !== root ||
			displayedData.rootMeaning !== rootMeaning ||
			displayedData.rootTransliteration !== rootTransliteration ||
			displayedData.meanings.join("|") !== meanings.join("|") ||
			(displayedData.senseMeanings ?? []).join("|") !==
				resolvedSenseMeanings.join("|") ||
			(displayedData.fullerMeanings ?? []).join("|") !==
				resolvedFullerMeanings.join("|") ||
			(displayedData.studyMeanings ?? []).join("|") !==
				resolvedStudyMeanings.join("|") ||
			(displayedData.qumranMeanings ?? []).join("|") !==
				(qumranMeanings ?? []).join("|") ||
			displayedData.qumranWord !== qumranWord ||
			displayedData.qumranStrong !== qumranStrong ||
			displayedData.qumranRoot !== qumranRoot ||
			displayedData.qumranRootMeaning !== qumranRootMeaning ||
			displayedData.qumranRootTransliteration !== qumranRootTransliteration ||
			displayedData.qumranCommentary !== qumranCommentary ||
			displayedData.qumranTransliteration !== qumranTransliteration ||
			displayedData.instances
				.map((item) => `${item.verse}:${item.text}`)
				.join("|") !==
				instances.map((item) => `${item.verse}:${item.text}`).join("|");

		if (!identityChanged && !enrichmentChanged) return undefined;

		if (identityChanged) {
			setShowAllSenses(false);
			setExpandDetail(false);
			setDisplayedData({
				word,
				wordFromVerse,
				transliteration,
				meanings: isLoading ? [] : meanings,
				senseMeanings: isLoading ? [] : resolvedSenseMeanings,
				fullerMeanings: isLoading ? [] : resolvedFullerMeanings,
				studyMeanings: isLoading ? [] : resolvedStudyMeanings,
				root: isLoading ? undefined : root,
				rootTransliteration: isLoading ? undefined : rootTransliteration,
				rootMeaning: isLoading ? undefined : rootMeaning,
				prefixes,
				instances: isLoading ? [] : instances,
				qumranWord,
				qumranStrong,
				qumranTransliteration,
				qumranMeanings: isQumranLoading ? [] : qumranMeanings,
				qumranRoot: isQumranLoading ? undefined : qumranRoot,
				qumranRootTransliteration: isQumranLoading
					? undefined
					: qumranRootTransliteration,
				qumranRootMeaning: isQumranLoading ? undefined : qumranRootMeaning,
				qumranCommentary,
			});
			return undefined;
		}

		if (isLoading) {
			return undefined;
		}

		setDisplayedData({
			word,
			wordFromVerse,
			transliteration,
			meanings,
			senseMeanings: resolvedSenseMeanings,
			fullerMeanings: resolvedFullerMeanings,
			studyMeanings: resolvedStudyMeanings,
			root,
			rootTransliteration,
			rootMeaning,
			prefixes,
			instances,
			qumranWord,
			qumranStrong,
			qumranTransliteration,
			qumranMeanings,
			qumranRoot,
			qumranRootTransliteration,
			qumranRootMeaning,
			qumranCommentary,
		});
	}, [
		displayedData,
		instances,
		isLoading,
		isQumranLoading,
		meanings,
		resolvedSenseMeanings,
		resolvedFullerMeanings,
		resolvedStudyMeanings,
		qumranMeanings,
		prefixes,
		root,
		rootMeaning,
		rootTransliteration,
		transliteration,
		word,
		wordFromVerse,
		qumranWord,
		qumranStrong,
		qumranTransliteration,
		qumranRoot,
		qumranRootMeaning,
		qumranRootTransliteration,
		qumranCommentary,
	]);

	const instancesPanel = (
		<div className="pb-6" dir={isRTL ? "rtl" : "ltr"}>
			<h3
				className="mb-4"
				style={{
					fontFamily: "'Inter', sans-serif",
					fontSize: "11px",
					color: "var(--text-secondary)",
					fontWeight: 700,
					letterSpacing: "0.15em",
					textTransform: "uppercase",
				}}
			>
				{t("wordCard.tapToNavigate")}
			</h3>
			{instanceCounts && (
				<p className="mb-3 text-xs text-[var(--text-secondary)]">
					{t("wordCard.instanceCounts", instanceCounts)}
				</p>
			)}
			<div className="flex flex-wrap gap-2">
				{displayedData.instances.length > 0 ? (
					instanceItems.map((item) => (
						<button
							type="button"
							key={item.key}
							onClick={() => onInstanceClick(item.value.verse)}
							className="rounded-full bg-[var(--muted)] px-2 py-1 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--accent-foreground)]"
						>
							{formatVerseRef(item.value.verse, language)}
						</button>
					))
				) : (
					<div
						className="text-sm text-[var(--text-secondary)]"
						style={{ fontFamily: "'Inter', sans-serif" }}
					>
						{t("wordCard.noInstances")}
					</div>
				)}
			</div>
		</div>
	);
	const tabs = [
		...(showQumranTab
			? [{ id: "qumran" as const, label: t("wordCard.qumran") }]
			: []),
		{
			id: "masoretic" as const,
			label: showQumranTab ? t("wordCard.masoretic") : labels.meanings,
		},
		...(!interlinear
			? [{ id: "instances" as const, label: t("wordCard.instances") }]
			: []),
	];
	return (
		<div
			className="space-y-4 py-2"
			style={{
				opacity: isTransitioning ? 0.8 : 1,
				transition: "opacity 160ms ease",
			}}
		>
			<div className="flex justify-end">
				{onClose && (
					<button
						type="button"
						onClick={onClose}
						className="rounded-full p-2 transition-all hover:scale-105 active:scale-95"
						style={{
							backgroundColor: "var(--neomorph-bg)",
							border: "1px solid var(--neomorph-border)",
							boxShadow:
								"6px 6px 12px var(--neomorph-shadow-dark), -6px -6px 12px var(--neomorph-shadow-light)",
						}}
						aria-label={t("wordCard.close")}
					>
						<X className="w-4 h-4 text-[var(--text-secondary)]" />
					</button>
				)}
			</div>

			{/* Word - Large centered */}
			<div className="text-center space-y-2">
				<div
					style={{
						fontFamily: isQumranTab ? qumranFontFamily : "'Cardo', serif",
						fontSize: isQumranTab ? qumranWordFontSize : masoreticWordFontSize,
						direction: sourceLanguage === "greek" ? "ltr" : "rtl",
						lineHeight:
							compactHeader || (isQumranTab && hasMultiWordDisplay)
								? 1.35
								: 1.8,
						letterSpacing:
							isQumranTab && hasMultiWordDisplay ? "0.015em" : "0.05em",
						fontWeight: 400,
						wordSpacing:
							isQumranTab && hasMultiWordDisplay ? "0.02em" : "0.1em",
					}}
				>
					{prefixSegments.prefixes.length > 0 && !isQumranTab ? (
						<span style={{ color: "var(--text-hebrew)" }}>
							{normalizeHebrewDisplay(
								`${prefixSegments.prefixes.join("")}${prefixSegments.root}`,
							)}
						</span>
					) : (
						<span
							style={{
								color: isQumranTab ? qumranTextColor : "var(--text-hebrew)",
							}}
						>
							{sourceLanguage === "greek"
								? displayWord.replace(/\//g, "")
								: normalizeHebrewDisplay(displayWord.replace(/\//g, ""))}
						</span>
					)}
				</div>

				{/* Transliteration */}
				{compactHeader && (
					<>
						<div className="flex flex-wrap items-baseline justify-center gap-x-3 text-xs text-[var(--text-secondary)]">
							{lemma &&
								lemma.normalize() !==
									displayWord.replaceAll("/", "").normalize() && (
									<bdi className="text-xl">{lemma}</bdi>
								)}
							<bdi>{activeTransliteration ?? entry?.transliteration}</bdi>
							<bdi>{activeStrongNumber ?? entry?.strong}</bdi>
							{entry?.sourceLanguage === "aramaic" && (
								<span>{labels.aramaic}</span>
							)}
						</div>
						{morphology && (
							<p className="text-sm text-[var(--text-secondary)]">
								{morphology}
							</p>
						)}
						{contextualGloss && (
							<p className="text-sm">
								{labels.verse} <bdi>{previewGloss}</bdi>
							</p>
						)}
					</>
				)}
				{!compactHeader && activeStrongNumber && (
					<div
						style={{
							fontFamily: "'Inter', sans-serif",
							fontSize: "11px",
							color: "var(--text-secondary)",
							textTransform: "uppercase",
							letterSpacing: "0.12em",
							fontWeight: 500,
							marginTop: "8px",
						}}
					>
						{activeStrongNumber}
					</div>
				)}

				{!compactHeader && activeTransliteration && (
					<div
						style={{
							fontFamily: "'Inter', sans-serif",
							fontSize: "11px",
							color: "var(--text-secondary)",
							textTransform: "uppercase",
							letterSpacing: "0.15em",
							fontWeight: 500,
							marginTop: "12px",
						}}
					>
						{activeTransliteration}
					</div>
				)}
				{!interlinear && !isQumranTab && morphology && (
					<p className="text-sm text-[var(--text-secondary)]">{morphology}</p>
				)}
			</div>

			{tabs.length > 1 && (
				<div
					className={
						interlinear
							? "flex justify-center gap-4"
							: "flex w-fit mx-auto gap-0.5 border border-[var(--accent)] rounded-full p-0.5"
					}
				>
					{tabs.map(({ id, label }) => (
						<button
							key={id}
							type="button"
							aria-pressed={activeTab === id}
							onClick={() => setActiveTab(id)}
							className={
								interlinear
									? "border-b-2 border-transparent py-1 text-xs font-semibold uppercase tracking-wider aria-pressed:border-[var(--accent)]"
									: "rounded-full py-1 px-3 text-[10px] tracking-wider uppercase font-bold text-[var(--text-secondary)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-foreground)]"
							}
						>
							{label}
						</button>
					))}
				</div>
			)}

			{activeTab === "masoretic" ? (
				<div className="space-y-5 text-center">
					<section className="space-y-3">
						<h3 className="text-[11px] font-bold tracking-[0.15em] uppercase text-[var(--text-secondary)]">
							{interlinear ? labels.meanings : t("wordCard.senses")}
						</h3>
						{entry?.fallbackFrom && (
							<p className="text-xs text-[var(--text-secondary)]">
								{labels.fallback}
							</p>
						)}
						{isLoading && !senses.length ? (
							t("wordCard.loadingDefinitions")
						) : !interlinear ? (
							previewGloss || senses.length ? (
								<ul
									dir={isRTL ? "rtl" : "ltr"}
									className="flex flex-wrap justify-center items-center gap-2"
								>
									{previewGloss && (
										<li className="rounded bg-[var(--accent-light)] text-[var(--accent-darker)] px-3 py-1 text-[15px] font-medium">
											{formatMeaning(previewGloss)}
										</li>
									)}
									{senses.map((sense) => (
										<li
											key={sense}
											className="rounded-full px-2.5 py-1 text-sm bg-[var(--surface-elevated)] text-[var(--text-primary)]"
										>
											{formatMeaning(sense)}
										</li>
									))}
								</ul>
							) : (
								<p>{properName ? labels.proper : labels.empty}</p>
							)
						) : senses.length ? (
							<ol
								dir={isRTL ? "rtl" : "ltr"}
								className="mx-auto w-fit list-decimal space-y-2 ps-6 text-start text-[15px] leading-relaxed marker:text-[var(--text-secondary)]"
							>
								{senses.map((sense, index) => (
									<li
										key={sense}
										className="border-s-2 ps-3"
										style={{
											borderInlineStartColor:
												index === matched ? "var(--accent)" : "transparent",
										}}
									>
										{formatMeaning(sense)}
									</li>
								))}
							</ol>
						) : (
							<p>
								{labels.empty}
								{properName && ` · ${labels.proper}`}
							</p>
						)}
						{hasMoreSenses && (
							<button
								type="button"
								className="text-sm text-[var(--accent)]"
								aria-expanded={showAllSenses}
								onClick={() => setShowAllSenses((open) => !open)}
							>
								{showAllSenses
									? t("wordCard.hideStudy")
									: labels.moreSenses(remaining)}
							</button>
						)}
						{(detailItems.length > 0 || derivationText) && (
							<div className="space-y-3 pt-2">
								<button
									type="button"
									className="text-xs uppercase tracking-wider font-semibold text-[var(--text-secondary)]"
									aria-expanded={expandDetail}
									onClick={() => setExpandDetail((open) => !open)}
								>
									{interlinear ? labels.more : t("wordCard.moreStudy")}
								</button>
								{expandDetail && (
									<>
										{derivationText && (
											<>
												<h3 className="text-xs font-semibold text-[var(--text-secondary)]">
													{t("wordCard.derivation")}
												</h3>
												<p dir="auto" className="text-[15px] leading-relaxed">
													{formatDerivationForDisplay(derivationText, t)}
												</p>
											</>
										)}
										{detailItems.map((item, index) => (
											<div key={item.key} className="space-y-2">
												{!interlinear &&
													(index === 0 ||
														item.kind !== detailItems[index - 1].kind) && (
														<h3 className="text-xs font-semibold text-[var(--text-secondary)]">
															{t(
																item.kind === "fuller"
																	? "wordCard.fullerMeaning"
																	: "wordCard.studyNotes",
															)}
														</h3>
													)}
												<DetailText
													text={item.text}
													more={labels.moreDetail}
													less={t("wordCard.lessDetail")}
												/>
											</div>
										))}
									</>
								)}
							</div>
						)}
					</section>
					{sourceLanguage === "greek" && verse && strongNumber && (
						<LxxSection
							key={verse.book_id}
							book={verse.book_id}
							strong={strongNumber}
							language={language}
						/>
					)}
					{displayedData.prefixes?.length ? (
						<div className="text-center space-y-4">
							<h3
								className="mb-2"
								style={{
									fontFamily: "'Inter', sans-serif",
									fontSize: "11px",
									color: "var(--text-secondary)",
									fontWeight: 700,
									letterSpacing: "0.15em",
									textTransform: "uppercase",
								}}
							>
								{t("wordCard.preposition")}
							</h3>
							{prefixItems.map((prefixItem, index) => {
								const prefixId = prefixItem.value;
								const entry = prefixEntries[prefixId];
								const meanings = prefixMeanings(
									prefixId,
									language,
									entry?.meanings,
								);
								const translit =
									language === "es"
										? entry?.transliteration_es
										: (entry?.transliteration_en ?? entry?.transliteration_es);
								const prefixText = stripMeteg(
									prefixSegments.prefixes[index]?.replace(/\//g, "") ??
										entry?.main_form ??
										"",
								);

								return (
									<div key={prefixItem.key} className="flex items-center gap-4">
										<div className="min-w-12">
											<div
												style={{
													fontFamily: "'Cardo', serif",
													fontSize: "48px",
													direction: "rtl",
													lineHeight: 1.4,
													fontWeight: 600,
													color: "var(--text-hebrew)",
												}}
											>
												{prefixText ? normalizeHebrewDisplay(prefixText) : null}
											</div>
											{translit ? (
												<div
													style={{
														fontFamily: "'Inter', sans-serif",
														fontSize: "11px",
														color: "var(--text-secondary)",
														textTransform: "uppercase",
														letterSpacing: "0.15em",
														fontWeight: 500,
													}}
												>
													{translit}
												</div>
											) : null}
										</div>
										{meanings.length ? (
											<ul className="grid flex-1 grid-cols-2 gap-1 text-sm [&>li:last-child:nth-child(odd)]:col-span-2">
												{orderedSenses(meanings).map((meaning) => (
													<li key={meaning}>{formatMeaning(meaning)}</li>
												))}
											</ul>
										) : null}
									</div>
								);
							})}
						</div>
					) : null}

					{showRoot && (
						<div className="pb-6">
							<h3
								className="mb-4"
								style={{
									fontFamily: "'Inter', sans-serif",
									fontSize: "11px",
									color: "var(--text-secondary)",
									fontWeight: 700,
									letterSpacing: "0.15em",
									textTransform: "uppercase",
								}}
							>
								{t("wordCard.root")}
							</h3>
							<div className="space-y-2">
								{hasRootInfo ? (
									<>
										{displayedData.root ? (
											<div
												style={{
													fontFamily: "'Cardo', serif",
													fontSize: "48px",
													direction: "rtl",
													color: "var(--accent)",
													fontWeight: 600,
													lineHeight: 1.4,
												}}
											>
												{normalizeHebrewDisplay(
													normalizeHebrew(displayedData.root).replace(
														/\//g,
														"",
													),
												)}
											</div>
										) : (
											<div
												style={{
													fontFamily: "'Inter', sans-serif",
													fontSize: "13px",
													color: "var(--text-secondary)",
													textTransform: "uppercase",
													letterSpacing: "0.12em",
													fontWeight: 600,
												}}
											>
												—
											</div>
										)}

										{rootStrongNumber && (
											<div
												style={{
													fontFamily: "'Inter', sans-serif",
													fontSize: "11px",
													color: "var(--text-secondary)",
													textTransform: "uppercase",
													letterSpacing: "0.12em",
													fontWeight: 500,
													marginTop: "6px",
												}}
											>
												{rootStrongNumber}
											</div>
										)}

										{displayedData.rootTransliteration && (
											<div
												style={{
													fontFamily: "'Inter', sans-serif",
													fontSize: "11px",
													color: "var(--text-secondary)",
													textTransform: "uppercase",
													letterSpacing: "0.12em",
													fontWeight: 500,
													marginTop: "8px",
												}}
											>
												{displayedData.rootTransliteration}
											</div>
										)}

										{/* Show meaning only if root differs from word */}
										{rootStrongNumber &&
											strongNumber &&
											rootStrongNumber !== strongNumber && (
												<div
													style={{
														fontFamily: "'Inter', sans-serif",
														fontSize: "15px",
														lineHeight: 1.5,
														marginTop: "12px",
													}}
													className="dark:text-[var(--text-secondary)]"
												>
													{displayedData.rootMeaning
														? formatMeaning(displayedData.rootMeaning)
														: "—"}
												</div>
											)}
									</>
								) : (
									<div
										style={{
											fontFamily: "'Inter', sans-serif",
											lineHeight: 1.5,
											textAlign: "center",
										}}
										className="dark:text-[var(--text-secondary)]"
									>
										<strong>{t("wordCard.alreadyRoot")}</strong>
									</div>
								)}
							</div>
						</div>
					)}
					<ContextualRelatedSection
						strong={rawStrong}
						verse={verse}
						language={language}
					/>
				</div>
			) : isQumranTab ? (
				<div className="space-y-6 text-center">
					<div className="pb-6">
						<h3
							className="mb-4"
							style={{
								fontFamily: "'Inter', sans-serif",
								fontSize: "11px",
								color: "var(--text-secondary)",
								fontWeight: 700,
								letterSpacing: "0.15em",
								textTransform: "uppercase",
							}}
						>
							{t("wordCard.commentary")}
						</h3>
						<div
							style={{
								fontFamily: "'Jost', sans-serif",
								fontSize: "15px",
								lineHeight: 1.6,
								fontWeight: 400,
								color: "var(--text-primary)",
							}}
							className="dark:text-[var(--text-secondary)]"
						>
							{displayedData.qumranCommentary || "—"}
						</div>
					</div>

					<div className="pb-6">
						<h3
							className="mb-4"
							style={{
								fontFamily: "'Inter', sans-serif",
								fontSize: "11px",
								color: "var(--text-secondary)",
								fontWeight: 700,
								letterSpacing: "0.15em",
								textTransform: "uppercase",
							}}
						>
							{t("wordCard.senses")}
						</h3>
						<div
							style={{
								fontFamily: "'Jost', sans-serif",
								fontSize: "18px",
								lineHeight: 1.5,
								fontWeight: 400,
								color: "var(--text-primary)",
							}}
							className="dark:text-[var(--text-secondary)]"
						>
							{isQumranLoading ? (
								t("wordCard.loadingDefinitions")
							) : qumranSenses.length ? (
								<ol className="mx-auto w-fit list-decimal space-y-2 ps-6 text-start text-[15px]">
									{qumranSenses.map((sense) => (
										<li key={sense}>{formatMeaning(sense)}</li>
									))}
								</ol>
							) : (
								labels.empty
							)}
						</div>
					</div>

					<div className="pb-6">
						<h3
							className="mb-4"
							style={{
								fontFamily: "'Inter', sans-serif",
								fontSize: "11px",
								color: "var(--text-secondary)",
								fontWeight: 700,
								letterSpacing: "0.15em",
								textTransform: "uppercase",
							}}
						>
							{t("wordCard.root")}
						</h3>
						<div className="space-y-2">
							{hasQumranRootInfo ? (
								<>
									{displayedData.qumranRoot ? (
										<div
											style={{
												fontFamily: qumranFontFamily,
												fontSize: "48px",
												direction: "rtl",
												color: "var(--text-hebrew)",
												fontWeight: 600,
												lineHeight: 1.4,
											}}
										>
											{normalizeHebrewDisplay(
												normalizeHebrew(displayedData.qumranRoot).replace(
													/\//g,
													"",
												),
											)}
										</div>
									) : (
										<div
											style={{
												fontFamily: "'Inter', sans-serif",
												fontSize: "13px",
												color: "var(--text-secondary)",
												textTransform: "uppercase",
												letterSpacing: "0.12em",
												fontWeight: 600,
											}}
										>
											—
										</div>
									)}

									{qumranRootStrongNumber && (
										<div
											style={{
												fontFamily: "'Inter', sans-serif",
												fontSize: "11px",
												color: "var(--text-secondary)",
												textTransform: "uppercase",
												letterSpacing: "0.12em",
												fontWeight: 500,
												marginTop: "6px",
											}}
										>
											{qumranRootStrongNumber}
										</div>
									)}

									{displayedData.qumranRootTransliteration && (
										<div
											style={{
												fontFamily: "'Inter', sans-serif",
												fontSize: "11px",
												color: "var(--text-secondary)",
												textTransform: "uppercase",
												letterSpacing: "0.12em",
												fontWeight: 500,
												marginTop: "8px",
											}}
										>
											{displayedData.qumranRootTransliteration}
										</div>
									)}

									{/* Show meaning only if root differs from word */}
									{qumranRootStrongNumber &&
										qumranStrong &&
										qumranRootStrongNumber !== qumranStrong && (
											<div
												style={{
													fontFamily: "'Inter', sans-serif",
													fontSize: "15px",
													lineHeight: 1.5,
													marginTop: "12px",
													color: "var(--text-primary)",
												}}
												className="dark:text-[var(--text-secondary)]"
											>
												{displayedData.qumranRootMeaning
													? formatMeaning(displayedData.qumranRootMeaning)
													: "—"}
											</div>
										)}
								</>
							) : (
								<div
									style={{
										fontFamily: "'Inter', sans-serif",
										lineHeight: 1.5,
										textAlign: "center",
									}}
									className="dark:text-[var(--text-secondary)]"
								>
									<strong>{t("wordCard.alreadyRoot")}</strong>
								</div>
							)}
						</div>
					</div>
				</div>
			) : null}
			{interlinear && !isQumranTab ? (
				<details className="space-y-4 text-center pb-6">
					<summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
						{t("wordCard.instances")}
					</summary>
					{instancesPanel}{" "}
				</details>
			) : (
				activeTab === "instances" && instancesPanel
			)}
		</div>
	);
}
