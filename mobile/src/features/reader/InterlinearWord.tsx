import { type BookGlosses, type Glosses, resolveGloss } from "@davar/shared/interlinear";
import type { AppLanguage } from "@davar/shared/translationConfig";
import type { ReactElement } from "react";
import { Text, View } from "react-native";
import { typography } from "@/src/theme";

export type ReaderGlosses = {
  fallback: Glosses;
  book?: BookGlosses;
};

type InterlinearWordProps = {
  children: ReactElement;
  glosses: ReaderGlosses;
  occurrence?: BookGlosses[string][number];
  strong?: string;
  language: AppLanguage;
  scale: number;
  color: string;
};

export function InterlinearWord({
  children,
  glosses,
  occurrence,
  strong,
  language,
  scale,
  color,
}: InterlinearWordProps) {
  const gloss = resolveGloss(glosses.fallback, strong, language, occurrence);
  if (!gloss) return children;
  const fontSize = typography.sizes.caption * Math.max(1, scale);
  return (
    <View style={{ alignItems: "center" }}>
      {children}
      <Text
        testID="interlinear-gloss"
        style={{
          color,
          fontFamily: typography.families.latinUI,
          fontSize,
          lineHeight: fontSize * typography.lineHeights.body,
          maxWidth: fontSize * 12,
          textAlign: "center",
          writingDirection: "ltr",
        }}
      >
        {gloss}
      </Text>
    </View>
  );
}
