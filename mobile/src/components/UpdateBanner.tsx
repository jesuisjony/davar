import { X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "@/src/i18n/useTranslation";
import { useUpdates } from "@/src/providers/UpdatesProvider";
import { updatePresentation } from "@/src/services/updatePresentation";
import { useAppStore } from "@/src/store/useAppStore";
import {
  getColors,
  getNeumorphShadowStyle,
  radii,
  spacing,
  typography,
} from "@/src/theme";

export function UpdateBanner() {
  const { status, restart } = useUpdates();
  const [dismissed, setDismissed] = useState(false);
  const { t, isRTL } = useTranslation();
  const insets = useSafeAreaInsets();
  const colors = getColors(useAppStore((state) => state.themeMode));
  if (!updatePresentation(status, dismissed).showBanner) return null;

  return (
    <View
      style={{
        ...getNeumorphShadowStyle("raised", colors),
        position: "absolute",
        top: insets.top + spacing[2],
        alignSelf: "center",
        maxWidth: "90%",
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center",
        backgroundColor: colors.surfaceElevated,
        borderRadius: radii.xl,
      }}
    >
      <Pressable
        accessibilityRole="button"
        onPress={restart}
        style={{
          flexShrink: 1,
          paddingHorizontal: spacing[4],
          paddingVertical: spacing[3],
        }}
      >
        <Text
          accessibilityLiveRegion="polite"
          style={{
            writingDirection: isRTL ? "rtl" : "ltr",
            fontFamily: typography.families.latinUIMedium,
            color: colors.primaryDeep,
          }}
        >
          {t("settings.updates.banner")}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("settings.updates.dismiss")}
        onPress={() => setDismissed(true)}
        style={{ padding: spacing[3] }}
      >
        <X size={20} color={colors.textPrimary} />
      </Pressable>
    </View>
  );
}
