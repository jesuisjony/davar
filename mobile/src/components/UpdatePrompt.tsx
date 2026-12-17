import { useMemo } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import portuguese from "@/src/i18n/updatePrompt.pt.json";
import { useTranslation } from "@/src/i18n/useTranslation";
import { useUpdates } from "@/src/providers/UpdatesProvider";
import { shouldShowUpdatePrompt } from "@/src/services/updatePresentation";
import { useAppStore } from "@/src/store/useAppStore";
import {
  getColors,
  getNeumorphShadowStyle,
  radii,
  spacing,
  typography,
} from "@/src/theme";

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
  const usesDeviceLanguage = useAppStore((state) => state.usesDeviceLanguage);
  const { get, isRTL } = useTranslation();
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

  const copy =
    usesDeviceLanguage &&
    /^pt(?:-|$)/i.test(Intl.DateTimeFormat().resolvedOptions().locale)
      ? portuguese
      : get<typeof portuguese>("settings.updates.prompt");
  const updating = status === "downloading";
  const action = status === "ready" ? copy.restart : copy.update;

  return (
    <SafeAreaView style={styles.overlay} accessibilityViewIsModal>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.panel}>
          <Image
            source={require("../../assets/images/android-icon-monochrome.png")}
            resizeMode="contain"
            accessibilityRole="image"
            accessibilityLabel={copy.logo}
            tintColor={colors.primaryDeep}
            style={styles.logo}
          />
          <Text accessibilityRole="header" style={styles.title}>
            {copy.title}
          </Text>
          <Text style={styles.message}>{copy.message}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: updating, busy: updating }}
            accessibilityLiveRegion="polite"
            disabled={updating}
            onPress={() => void apply()}
            style={({ pressed }) => [styles.update, pressed && styles.pressed]}
          >
            {updating && <ActivityIndicator color={colors.background} />}
            <Text style={styles.updateLabel}>
              {updating ? copy.updating : action}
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
            <Text style={styles.skipLabel}>{copy.skip}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: ReturnType<typeof getColors>, isRTL: boolean) {
  const text = {
    writingDirection: isRTL ? "rtl" : "ltr",
    textAlign: "center",
    fontFamily: isRTL
      ? typography.families.hebrewUI
      : typography.families.latinUI,
    fontSize: typography.sizes.body,
  } as const;
  const emphasis = isRTL
    ? typography.families.hebrewUI
    : typography.families.latinUISemiBold;
  return StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFill,
      zIndex: 20,
      backgroundColor: colors.background,
    },
    content: {
      flexGrow: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: spacing[6],
    },
    panel: {
      width: "100%",
      maxWidth: 360,
      alignItems: "center",
    },
    logo: { width: 144, height: 144 },
    title: {
      ...text,
      fontFamily: emphasis,
      fontSize: typography.sizes.h1,
      color: colors.textPrimary,
    },
    message: {
      ...text,
      marginTop: spacing[3],
      lineHeight: typography.sizes.body * typography.lineHeights.body,
      color: colors.askPlaceholder,
    },
    update: {
      ...getNeumorphShadowStyle("raised", colors),
      marginTop: spacing[10],
      flexDirection: isRTL ? "row-reverse" : "row",
      gap: spacing[2],
      width: "100%",
      minHeight: 52,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radii.full,
      backgroundColor: colors.primaryDeep,
      padding: spacing[3],
    },
    updateLabel: {
      ...text,
      flexShrink: 1,
      fontFamily: emphasis,
      color: colors.background,
    },
    skip: {
      marginTop: spacing[2],
      paddingHorizontal: spacing[6],
      minHeight: 48,
      justifyContent: "center",
    },
    skipLabel: {
      ...text,
      color: colors.primaryDeep,
    },
    pressed: { opacity: 0.6 },
  });
}
