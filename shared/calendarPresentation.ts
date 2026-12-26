import type { CalendarState } from "./calendarClient";
import { calendarIsOutdated } from "./calendarRefresh";
import type { CalendarDay, CalendarResponse } from "./productContracts";
import type { AppLanguage } from "./translationConfig";

export const MOADIM = [
	{ id: "pesach", icon: "flame" },
	{ id: "hag_hamatzot", icon: "wheat" },
	{ id: "bikurim", icon: "sprout" },
	{ id: "shavuot", icon: "book-open" },
	{ id: "yom_teruah", icon: "megaphone" },
	{ id: "yom_hakipurim", icon: "heart" },
	{ id: "sukkot", icon: "tent" },
	{ id: "shemini_atzeret", icon: "users" },
] as const;
export type MoedId = (typeof MOADIM)[number]["id"];
export type CalendarIcon = (typeof MOADIM)[number]["icon"];

export function normalizeMoed(event: string): MoedId | null {
	const id =
		event === "hag_hamatzot_last"
			? "hag_hamatzot"
			: event === "sukkot_last"
				? "sukkot"
				: event;
	return MOADIM.find((moed) => moed.id === id)?.id ?? null;
}

export function localSunsetClock(
	sunsetAt: string | null | undefined,
	timeZone: string | null | undefined,
	language: AppLanguage,
): string | null {
	if (!sunsetAt || !timeZone) return null;
	const instant = new Date(sunsetAt);
	if (Number.isNaN(instant.getTime())) return null;
	try {
		return new Intl.DateTimeFormat(language, {
			hour: "numeric",
			minute: "2-digit",
			timeZone,
		}).format(instant);
	} catch {
		return null;
	}
}

export function confirmedMoadim(day: CalendarDay | undefined): MoedId[] {
	if (!day) return [];
	const observedMonth =
		day.biblical.day !== null &&
		day.month_status === "confirmed" &&
		(day.year_start_status === "confirmed" ||
			day.month_identity?.status === "manual");
	const counted = new Set(
		(day.counted_events ?? [])
			.filter((event) => event.status === "calculated")
			.map((event) => event.event_id),
	);
	return [
		...new Set(
			day.events
				.map(normalizeMoed)
				.filter(
					(id): id is MoedId =>
						id !== null &&
						(observedMonth ||
							((id === "bikurim" || id === "shavuot") && counted.has(id))),
				),
		),
	];
}

export function readingCalendarDay(
	calendar: CalendarResponse | null,
	showEveryDay: boolean,
	now = Date.now(),
): CalendarDay | null {
	const day = calendar?.days[0];
	if (
		!calendar ||
		calendarIsOutdated(calendar, now) ||
		!day ||
		day.biblical.day === null ||
		day.month_status !== "confirmed"
	)
		return null;
	return showEveryDay || confirmedMoadim(day).length > 0 ? day : null;
}

export type ReadingCalendarPill =
	| { kind: "day"; day: CalendarDay }
	| {
			kind: "status";
			messageKey:
				| "calendar.loading"
				| "calendar.chooseCityPill"
				| "calendar.dayUnavailable"
				| "calendar.awaitingConfirmation";
	  };

export function readingCalendarPill(
	state: Pick<CalendarState, "calendar" | "city" | "restored" | "busy" | "error">,
	showEveryDay: boolean,
	now = Date.now(),
): ReadingCalendarPill | null {
	const day = readingCalendarDay(state.calendar, showEveryDay, now);
	if (day) return { kind: "day", day };
	if (!showEveryDay) return null;
	if (!state.restored)
		return { kind: "status", messageKey: "calendar.loading" };
	if (!state.city)
		return { kind: "status", messageKey: "calendar.chooseCityPill" };
	if (state.busy && !state.calendar)
		return { kind: "status", messageKey: "calendar.loading" };
	if (
		state.error ||
		!state.calendar?.days[0] ||
		calendarIsOutdated(state.calendar, now)
	)
		return { kind: "status", messageKey: "calendar.dayUnavailable" };
	return { kind: "status", messageKey: "calendar.awaitingConfirmation" };
}

const biblicalMonths = [
	"aviv",
	"ziv",
	"third_month",
	"fourth_month",
	"fifth_month",
	"sixth_month",
	"etanim",
	"bul",
	"ninth_month",
	"tenth_month",
	"eleventh_month",
	"twelfth_month",
];

function deriveShavuotDate(days: readonly CalendarDay[], shavuot: CalendarDay) {
	let previous: CalendarDay | undefined;
	for (const day of days) {
		if (
			day.civil_date < shavuot.civil_date &&
			day.month_status === "confirmed" &&
			(!previous || day.civil_date > previous.civil_date)
		) {
			previous = day;
		}
	}
	if (previous?.biblical.day !== 30) return null;
	const day =
		(Date.parse(shavuot.civil_date) - Date.parse(previous.civil_date)) /
		86_400_000;
	if (!(day >= 1 && day <= 29)) return null;
	const ordinal = previous.biblical.month_ordinal;
	return {
		day,
		month_id: ordinal ? (biblicalMonths[ordinal] ?? null) : null,
		month_ordinal: ordinal && ordinal < 12 ? ordinal + 1 : null,
	};
}

export function annualMoadim(calendar: CalendarResponse | null, year: number) {
	if (!calendar) return [];
	return MOADIM.map((moed) => {
		const days = calendar.days.filter(
			(day) =>
				day.civil_date.startsWith(`${year}-`) &&
				confirmedMoadim(day).includes(moed.id),
		);
		const derived =
			moed.id === "shavuot" &&
			days.length === 1 &&
			days[0].biblical.day === null
				? deriveShavuotDate(calendar.days, days[0])
				: null;
		return { ...moed, days, derived };
	});
}

export function dayNavLabel(
	viewingToday: boolean,
	civilDate: string | null | undefined,
	language: AppLanguage,
	copy: { readonly today: string; readonly pending: string },
): string {
	if (viewingToday) return copy.today;
	if (!civilDate) return copy.pending;
	const instant = new Date(`${civilDate}T12:00:00Z`);
	if (Number.isNaN(instant.getTime())) return copy.pending;
	try {
		return new Intl.DateTimeFormat(language, {
			weekday: "long",
			timeZone: "UTC",
		}).format(instant);
	} catch {
		return copy.pending;
	}
}

function formatCivilDate(
	civilDate: string,
	language: AppLanguage,
	year = false,
): string {
	const instant = new Date(`${civilDate}T12:00:00Z`);
	if (Number.isNaN(instant.getTime())) return civilDate;
	const options: Intl.DateTimeFormatOptions = {
		day: "numeric",
		month: "long",
		timeZone: "UTC",
	};
	if (year) options.year = "numeric";
	try {
		return new Intl.DateTimeFormat(language, options).format(instant);
	} catch {
		return civilDate;
	}
}

export function gregorianDateCaption(
	civilDate: string,
	language: AppLanguage,
	t: (key: string, params?: Record<string, string | number>) => string,
): string {
	return t("calendar.gregorianDate", {
		date: formatCivilDate(civilDate, language, true),
	});
}

type Translate = (
	key: string,
	params?: Record<string, string | number>,
) => string;

function monthName(id: string | null, t: Translate): string | null {
	if (!id) return null;
	const value = t(`calendar.months.${id}`);
	return value && value !== id && !value.startsWith("calendar.") ? value : null;
}

export function formatBiblicalDate(
	{ day, month_id, month_ordinal }: CalendarDay["biblical"],
	language: AppLanguage,
	t: Translate,
) {
	if (day === null) {
		const awaiting = t("calendar.awaitingMoon");
		return { month: awaiting, label: awaiting };
	}
	const name = monthName(month_id, t);
	if (name) {
		return {
			month: name,
			label: t("calendar.dayWithMonth", { month: name, day }),
		};
	}
	const number =
		month_ordinal !== null &&
		Number.isInteger(month_ordinal) &&
		month_ordinal >= 1 &&
		month_ordinal <= 13
			? month_ordinal
			: "?";
	const month = t("calendar.monthNumber", { number });
	const date = t("calendar.day", { day });
	return {
		month,
		label: language === "he" ? `${date} / ${month}` : `${month} / ${date}`,
	};
}

export function formatTimeCity(
	time: string | null,
	city: string,
	language: AppLanguage,
) {
	return [time, city]
		.filter(Boolean)
		.map((value) => (language === "he" ? `\u2068${value}\u2069` : value))
		.join(" · ");
}

type MoedRow = {
	days: readonly CalendarDay[];
	derived?: CalendarDay["biblical"] | null;
};

function biblicalMoedLabel(
	{ days, derived }: MoedRow,
	t: Translate,
): string | null {
	if (days.length === 1) {
		const { day, month_id, month_ordinal } = derived ?? days[0].biblical;
		if (day === null) return null;
		const month =
			monthName(month_id, t) ??
			(derived
				? t("calendar.monthNumber", { number: month_ordinal ?? "?" })
				: null);
		return month
			? t("calendar.dayWithMonth", { month, day })
			: t("calendar.day", { day });
	}
	const first = days[0];
	const last = days[days.length - 1];
	const month = monthName(first.biblical.month_id, t);
	if (first.biblical.day === null || last.biblical.day === null || !month)
		return null;
	return t("calendar.monthRange", {
		month,
		first: first.biblical.day,
		last: last.biblical.day,
	});
}

export function moedRowDates(
	row: MoedRow,
	language: AppLanguage,
	t: Translate,
) {
	const { days } = row;
	if (!days.length) return null;
	const first = formatCivilDate(days[0].civil_date, language);
	const last = formatCivilDate(days[days.length - 1].civil_date, language);
	const civil = first === last ? first : `${first} \u2013 ${last}`;
	return { biblical: biblicalMoedLabel(row, t), civil };
}

export function calendarYear(timezone: string, now = new Date()): number {
	return Number(
		new Intl.DateTimeFormat("en", {
			timeZone: timezone,
			year: "numeric",
		}).format(now),
	);
}

export function calendarUrl(value: string | null | undefined): string | null {
	if (!value) return null;
	try {
		const url = new URL(value);
		return url.protocol === "https:" || url.protocol === "http:"
			? url.href
			: null;
	} catch {
		return null;
	}
}

export function calendarSources(
	calendar: CalendarResponse | null,
	day = calendar?.days[0],
) {
	const sources: { id: string; name: string; url: string }[] = [];
	const site = calendarUrl(calendar?.source?.url);
	if (site && !calendar?.source?.development_fixture)
		sources.push({ id: "provider", name: calendar!.source!.name, url: site });
	const report = calendarUrl(
		day?.observation?.source_url ?? day?.counted_events?.[0]?.source_url,
	);
	if (
		report &&
		!day?.observation?.development_fixture &&
		!sources.some((source) => source.url === report)
	)
		sources.push({ id: "observation", name: "observation", url: report });
	return sources;
}
