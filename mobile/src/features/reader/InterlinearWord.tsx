import { type Glosses, resolveGloss } from "@davar/shared/interlinear";
import type { AppLanguage } from "@davar/shared/translationConfig";
import type { ReactElement } from "react";
import { Text, View } from "react-native";
import { typography } from "@/src/theme";

type InterlinearWordProps = {
  children: ReactElement;
  glosses: Glosses;
  strong?: string;
  language: AppLanguage;
  scale: number;
  color: string;
};

export function InterlinearWord({
  children,
  glosses,
  strong,
  language,
  scale,
  color,
}: InterlinearWordProps) {
  const gloss = resolveGloss(glosses, strong, language);
  if (!gloss) return children;
  const fontSize = typography.sizes.caption * Math.max(1, scale);
  return (
    <View style={{ alignItems: "center" }}>
      {children}
      <Text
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
