import { useMemo } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "@/src/i18n/useTranslation";
import { useUpdates } from "@/src/providers/UpdatesProvider";
import { shouldShowUpdatePrompt } from "@/src/services/updatePresentation";
import { useAppStore } from "@/src/store/useAppStore";
import { getColors, radii, spacing, typography } from "@/src/theme";

export function UpdatePrompt() {
  const {
    status,
    offeredUpdateId,
    enabled,
    skipsReady,
    skippedIds,
    apply,
    skip,
  } = useUpdates();
  const online = useAppStore((state) => state.isConnected);
  const themeMode = useAppStore((state) => state.themeMode);
  const { t, isRTL } = useTranslation();
  const colors = getColors(themeMode);
  const styles = useMemo(() => createStyles(colors, isRTL), [colors, isRTL]);
  const visible =
    skipsReady &&
    shouldShowUpdatePrompt({
      enabled,
      online,
      status,
      updateId: offeredUpdateId,
      skippedIds,
    });
  if (!visible) return null;

  const updating = status === "downloading";

  return (
    <View style={styles.overlay}>
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <View style={styles.content}>
          <View style={styles.header}>
            <Image
              source={require("../../assets/images/android-icon-monochrome.png")}
              resizeMode="contain"
              accessibilityRole="image"
              accessibilityLabel={t("settings.updates.prompt.logo")}
              tintColor={themeMode === "dark" ? colors.background : undefined}
              style={styles.logo}
            />
          </View>
          <Text accessibilityLiveRegion="polite" style={styles.message}>
            {t(
              updating
                ? "settings.updates.prompt.updating"
                : "settings.updates.prompt.message",
            )}
          </Text>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: updating, busy: updating }}
              disabled={updating}
              onPress={() => void apply()}
              style={({ pressed }) => [
                styles.update,
                (pressed || updating) && styles.pressed,
              ]}
            >
              <Text style={styles.updateLabel}>
                {t("settings.updates.prompt.update")}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: updating }}
              disabled={updating}
              onPress={skip}
              style={({ pressed }) => [
                styles.skip,
                (pressed || updating) && styles.pressed,
              ]}
            >
              <Text style={styles.skipLabel}>
                {t("settings.updates.prompt.skip")}
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

function createStyles(colors: ReturnType<typeof getColors>, isRTL: boolean) {
  const writingDirection = isRTL ? "rtl" : "ltr";
  const fontFamily = isRTL
    ? typography.families.hebrewUI
    : typography.families.latinUI;
  return StyleSheet.create({
    overlay: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      zIndex: 20,
      backgroundColor: colors.background,
    },
    safe: { flex: 1 },
    content: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: spacing[6],
      gap: spacing[4],
    },
    header: {
      alignSelf: "stretch",
      alignItems: "center",
      backgroundColor: colors.primaryDeep,
      borderRadius: radii.lg,
    },
    logo: {
      width: 160,
      height: 160,
    },
    message: {
      writingDirection,
      textAlign: "center",
      fontFamily,
      fontSize: typography.sizes.body,
      lineHeight: typography.sizes.body * typography.lineHeights.body,
      color: colors.textPrimary,
    },
    actions: {
      flexDirection: isRTL ? "row-reverse" : "row",
      alignItems: "center",
      gap: spacing[3],
    },
    update: {
      flexShrink: 1,
      minHeight: 48,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radii.lg,
      backgroundColor: colors.primaryDeep,
      paddingHorizontal: spacing[4],
    },
    updateLabel: {
      writingDirection,
      fontFamily: isRTL
        ? typography.families.hebrewUI
        : typography.families.latinUISemiBold,
      fontSize: typography.sizes.body,
      color: colors.background,
    },
    skip: {
      flexShrink: 1,
      paddingHorizontal: spacing[4],
      minHeight: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    skipLabel: {
      writingDirection,
      fontFamily,
      fontSize: typography.sizes.body,
      color: colors.textSecondary,
    },
    pressed: { opacity: 0.6 },
  });
}
