import { router } from "expo-router";
import { CalendarDays } from "lucide-react-native";
import { Pressable, Text } from "react-native";
import {
  confirmedMoadim,
  formatBiblicalDate,
  readingCalendarPill,
} from "@davar/shared/calendarPresentation";
import { useAppStore } from "@/src/store/useAppStore";
import { useTranslation } from "@/src/i18n/useTranslation";
import { useProductStyle } from "../product/ui";
import { useCalendar } from "./useCalendar";

export function CalendarDayPill() {
  const calendarState = useCalendar();
  const everyDay = useAppStore((state) => state.showCalendarDayPill);
  const { t, isRTL, language } = useTranslation();
  const { colors } = useProductStyle();
  const pill = readingCalendarPill(calendarState, everyDay);
  if (!pill) return null;
  const day = pill.kind === "day" ? pill.day : undefined;
  const label =
    pill.kind === "status"
      ? t(pill.messageKey)
      : formatBiblicalDate(pill.day.biblical, language, t).label;
  const moadim = confirmedMoadim(day).map((id) => t(`calendar.events.${id}`));
  return (
    <Pressable
      testID="calendar-day-pill"
      accessibilityRole="button"
      accessibilityLabel={[label, ...moadim].join(" · ")}
      onPress={(event) => {
        event.stopPropagation();
        router.navigate("/(tabs)/widgets");
      }}
      style={({ pressed }) => ({
        alignSelf: "center",
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center",
        gap: 6,
        borderRadius: 999,
        paddingVertical: 7,
        paddingHorizontal: 14,
        marginBottom: 12,
        backgroundColor: colors.surfaceElevated,
        opacity: pressed ? 0.65 : 1,
      })}
    >
      <CalendarDays size={14} color={colors.primaryDeep} />
      <Text
        style={{
          fontFamily: "Inter_500Medium",
          color: colors.textPrimary,
          flexShrink: 1,
          fontSize: 12,
          writingDirection: isRTL ? "rtl" : "ltr",
        }}
      >
        {[label, ...moadim].join(" · ")}
      </Text>
    </Pressable>
  );
}
