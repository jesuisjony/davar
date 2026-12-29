import { InterlinearWord, type ReaderGlosses } from "./InterlinearWord";
import { useCallback } from "react";
import { Pressable, Text, View, type TextStyle } from "react-native";
import { getColors, typography } from "@/src/theme";
import type { TranslationFootnote } from "@/src/types/api";
import type { DisplayVerse } from "@/src/services/scripture";
import type { AppLanguage } from "@/src/services/storage";
import type { BesorahLanguage } from "@davar/shared/greekBesorah";
import { stripCantillation, stripMeteg, stripNikud } from "@/src/utils/hebrew";
import { renderTranslationFlowText } from "@/src/features/reader/translationFlow";
import { createStyles } from "@/src/features/reader/verseDetailStyles";

type ChapterFlowProps = {
  flowItems: DisplayVerse[];
  glosses?: ReaderGlosses;
  translationOnly: boolean;
  language: AppLanguage;
  styles: ReturnType<typeof createStyles>;
  colors: ReturnType<typeof getColors>;
  hebrewFontScale: number;
  textScale: number;
  besorahLanguage: BesorahLanguage;
  showNikud: boolean;
  showCantillation: boolean;
  selectedWordVerseId: string | null;
  selectedWord: DisplayVerse["words"][number] | null;
  onTogglePills: () => void;
  onWordPress: (
    word: DisplayVerse["words"][number] | null,
    verseId: string,
  ) => void;
  onFootnotePress: (footnote: TranslationFootnote) => void;
  t: (key: string) => string;
};

export const ChapterFlow = ({
  flowItems,
  glosses,
  translationOnly,
  language,
  styles,
  colors,
  hebrewFontScale,
  textScale,
  besorahLanguage,
  showNikud,
  showCantillation,
  selectedWordVerseId,
  selectedWord,
  onTogglePills,
  onWordPress,
  onFootnotePress,
  t,
}: ChapterFlowProps) => {
  const normalizeFlowHebrew = useCallback(
    (text: string) => {
      let normalized = text;
      if (!showNikud) {
        normalized = stripNikud(normalized);
      }
      if (!showCantillation) {
        normalized = stripCantillation(normalized);
      }
      normalized = stripMeteg(normalized);
      return normalized.replace(/\//g, "");
    },
    [showCantillation, showNikud],
  );

  const greek = (flowItems[0]?.sourceLanguage ?? besorahLanguage) === "greek";
  const scale = hebrewFontScale * textScale;
  const fontSize = typography.sizes.hebrewVerseMedium * scale;
  const sourceStyle: TextStyle[] = [
    styles.chapterHebrewFlowText,
    {
      fontSize: fontSize * 1.06,
      lineHeight: fontSize * typography.lineHeights.hebrewScripture,
      textAlign: greek ? "left" : "right",
      writingDirection: greek ? "ltr" : "rtl",
    },
  ];

  const renderSource = () => {
    const words = flowItems.flatMap((item) => {
      if (item.available === false || !item.words.length) {
        return (
          <Text key={item.id} style={sourceStyle}>
            {item.available === false
              ? t("verse.greekUnavailable")
              : normalizeFlowHebrew(item.hebrew)}{" "}
          </Text>
        );
      }
      return item.words.map((word, index) => {
        const text = normalizeFlowHebrew(word.text);
        const key = `${item.id}-${word.position}-${index}`;
        const props = {
          testID: `sefer-${item.id}-${word.position}`,
          accessibilityRole: "button" as const,
          onPress: () => onWordPress(word, item.id),
          style:
            selectedWordVerseId === item.id &&
            selectedWord?.position === word.position
              ? { backgroundColor: colors.primaryLight }
              : undefined,
        };
        return glosses ? (
          <Pressable key={key} {...props}>
            <InterlinearWord
              glosses={glosses}
              occurrence={glosses.book?.[`${item.sourceChapter}:${item.sourceVerse}`]?.[index]}
              strong={word.strong}
              language={language}
              scale={scale}
              color={colors.textSecondary}
            >
              <Text style={sourceStyle}>{text}</Text>
            </InterlinearWord>
          </Pressable>
        ) : (
          <Text key={key} accessibilityLabel={text} {...props}>
            {text}{" "}
          </Text>
        );
      });
    });
    return glosses ? (
      <View
        style={{
          flexDirection: greek ? "row" : "row-reverse",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        {words}
      </View>
    ) : (
      <Text style={sourceStyle}>{words}</Text>
    );
  };

  return (
    <Pressable onPress={onTogglePills}>
      {translationOnly ? (
        <Text style={styles.chapterTranslationFlowText}>
          {flowItems.map((item, index) => (
            <Text key={item.id}>
              <Text style={styles.chapterTranslationVerseNumber}>
                [{item.verse}]
              </Text>{" "}
              {renderTranslationFlowText(
                language === "es" && !(item.translation ?? "").trim()
                  ? t("verse.missingSpanishTranslation")
                  : (item.translation ?? ""),
                language === "es" ? item.translation_footnotes : undefined,
                language === "es" ? onFootnotePress : undefined,
                colors.accentCopper,
                language === "es",
              )}
              {index < flowItems.length - 1 ? "\u200E " : ""}
            </Text>
          ))}
        </Text>
      ) : (
        renderSource()
      )}
    </Pressable>
  );
};
