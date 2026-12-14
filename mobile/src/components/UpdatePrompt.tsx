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
          <Image
            source={require("../../assets/images/davar_nobackground.png")}
            resizeMode="contain"
            accessibilityRole="image"
            accessibilityLabel={t("settings.updates.prompt.logo")}
            style={[styles.logo, themeMode === "dark" && styles.logoOnDark]}
          />
          <Text accessibilityLiveRegion="polite" style={styles.message}>
            {t(
              updating
                ? "settings.updates.prompt.updating"
                : "settings.updates.prompt.message",
            )}
          </Text>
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
    logo: {
      width: 160,
      height: 160,
    },
    logoOnDark: {
      tintColor: colors.textPrimary,
    },
    message: {
      writingDirection,
      textAlign: "center",
      fontFamily,
      fontSize: typography.sizes.body,
      lineHeight: typography.sizes.body * typography.lineHeights.body,
      color: colors.textPrimary,
    },
    update: {
      alignSelf: "stretch",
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
      color: "#FFFFFF",
    },
    skip: {
      alignSelf: "stretch",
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
