import { CalendarDays } from "lucide-react";
import {
	confirmedMoadim,
	formatBiblicalDate,
	readingCalendarPill,
} from "@davar/shared/calendarPresentation";
import { useCalendar } from "../hooks/useCalendar";
import { useTranslation, type AppLanguage } from "../hooks/useTranslation";

export function CalendarDayPill({
	language,
	showEveryDay,
	onOpenCalendar,
}: {
	language: AppLanguage;
	showEveryDay: boolean;
	onOpenCalendar: () => void;
}) {
	const calendarState = useCalendar();
	const { t } = useTranslation(language);
	const pill = readingCalendarPill(calendarState, showEveryDay);
	if (!pill) return null;
	const day = pill.kind === "day" ? pill.day : undefined;
	const label =
		pill.kind === "status"
			? t(pill.messageKey)
			: formatBiblicalDate(pill.day.biblical, language, t).label;
	return (
		<button
			type="button"
			data-testid="calendar-day-pill"
			onClick={onOpenCalendar}
			className="inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs text-[var(--text-primary)] bg-[var(--accent-glow)]"
			style={{ fontFamily: "Inter, sans-serif" }}
		>
			<CalendarDays size={14} aria-hidden="true" />
			{[
				label,
				...confirmedMoadim(day).map((id) => t(`calendar.events.${id}`)),
			].join(" · ")}
		</button>
	);
}
