import { useEffect, useState } from "react";
import { Animated, Pressable, Text } from "react-native";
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

export function SettingsUpdatePill() {
  const { t, isRTL } = useTranslation();
  const mode = useAppStore((state) => state.themeMode);
  const colors = getColors(mode);
  const updates = useUpdates();
  const { action, busy, buttonKey, messageKey } = updatePresentation(
    updates.status,
  );
  const disabled = !updates.enabled || busy;
  const highlighted = action !== "check" || updates.status === "downloading";
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: highlighted ? 1 : 0,
      duration: 300,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [highlighted, progress]);

  const backgroundColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.surfaceElevated, colors.primaryDarker],
  });
  const color = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [
      mode === "dark" ? colors.primaryLight : colors.primaryDarker,
      "#FFFFFF",
    ],
  });

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled, busy }}
        accessibilityLiveRegion="polite"
        disabled={disabled}
        onPress={updates[action]}
        style={({ pressed }) => ({
          alignSelf: "center",
          marginTop: spacing[4],
          opacity: pressed || !updates.enabled ? 0.65 : 1,
        })}
      >
        <Animated.View
          style={{
            ...getNeumorphShadowStyle("pressed", colors),
            backgroundColor,
            borderRadius: radii.full,
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: spacing[6],
            paddingVertical: spacing[3],
          }}
        >
          <Animated.Text
            style={{
              color,
              fontFamily: typography.families.latinUIMedium,
              fontSize: typography.sizes.bodySmall,
              textAlign: "center",
              writingDirection: isRTL ? "rtl" : "ltr",
            }}
          >
            {t(buttonKey)}
          </Animated.Text>
        </Animated.View>
      </Pressable>
      {messageKey && (
        <Text
          accessibilityLiveRegion="polite"
          style={{
            color: colors.textSecondary,
            fontFamily: typography.families.latinUI,
            fontSize: typography.sizes.caption,
            textAlign: "center",
            writingDirection: isRTL ? "rtl" : "ltr",
          }}
        >
          {t(messageKey)}
        </Text>
      )}
    </>
  );
}
