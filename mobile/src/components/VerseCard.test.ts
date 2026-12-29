import { expect, mock, test } from "bun:test";
import { join } from "node:path";
import { act, createElement } from "react";
import { create, type ReactTestRenderer } from "react-test-renderer";
import { greekChapterPath } from "@davar/shared/greekBesorah";
import { type Glosses, resolveGloss } from "@davar/shared/interlinear";
import { interlinearGlossesPath } from "@davar/shared/staticDataPaths";
import type { DisplayVerse, DisplayWord } from "../services/scriptureDisplay";

const state = {
  language: "en",
  themeMode: "light",
  hebrewFontScale: 1,
  showNikud: true,
  showCantillation: true,
  translationOnly: false,
};
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
mock.module("react-native", () => ({
  Platform: { OS: "ios", select: (styles: { ios: object }) => styles.ios },
  I18nManager: {},
  StyleSheet: { create: (styles: object) => styles },
  useWindowDimensions: () => ({ width: 390, height: 844 }),
  Modal: "dialog",
  Text: "span",
  View: "div",
  Pressable: "button",
}));
mock.module("expo-router", () => ({ router: {} }));
mock.module("lucide-react-native", () => ({ Sparkles: "svg" }));
mock.module("./ui/Skeleton", () => ({ Skeleton: "div" }));
mock.module("@/src/store/useAppStore", () => ({
  useAppStore: (select: (value: typeof state) => unknown) => select(state),
}));
mock.module("@/src/features/product/useProductCapabilities", () => ({
  useProductCapabilities: () => ({ capabilities: { flags: {} } }),
}));
const { VerseCard } = await import("./VerseCard");

test("glosses normalize prefixes and padded numbers and fall back to English", () => {
  const entries = {
    H7225: { en: "beginning", fr: "commencement", es: " " },
    G0746: { en: "beginning" },
  };
  expect(resolveGloss(entries, "Hb/H7225", "fr")).toBe("commencement");
  expect(resolveGloss(entries, "h07225", "es")).toBe("beginning");
  expect(resolveGloss(entries, "G746", "he")).toBe("beginning");
  expect(resolveGloss(entries, "G746", "fr")).toBe("beginning");
  expect(resolveGloss(entries, "Hb", "fr")).toBeUndefined();
});

const asset = (path: string) =>
  Bun.file(join(import.meta.dir, "../../../web/public/data", path)).json();

for (const book of ["genesis", "john"]) {
  test(`${book} 1:1 stacks each localized gloss inside its word button`, async () => {
    const greek = book === "john";
    const source = greek
      ? (await asset(greekChapterPath(book, 1))).verses[0]
      : (await asset("oe/genesis/1.json"))[0];
    const glosses: Glosses = await asset(interlinearGlossesPath());
    const verse: DisplayVerse = {
      ...source,
      book,
      bookId: book,
      id: `${book}-1-1`,
      translation: "",
      sourceLanguage: greek ? "greek" : "hebrew",
      words: source.words.map((word: DisplayWord, position: number) => ({
        ...word,
        position,
      })),
    };
    const onWordPress = mock();
    let tree: ReactTestRenderer;
    const render = async (entries?: Glosses) => {
      await act(async () => {
        const card = createElement(VerseCard, {
          variant: "detail",
          verse,
          glosses: entries,
          onWordPress,
        });
        if (tree) tree.update(card);
        else tree = create(card);
      });
      return tree!.root.findAllByProps({ testID: "verse-word" });
    };
    state.translationOnly = false;
    const originals = (await render()).map((button) =>
      button.findByType("span").children.join(""),
    );
    expect(originals).toHaveLength(verse.words.length);
    for (const language of ["en", "fr", "es"] as const) {
      state.language = language;
      const buttons = await render(glosses);
      expect(buttons).toHaveLength(verse.words.length);
      for (const [index, word] of verse.words.entries()) {
        const button = buttons[index];
        const gloss = glosses[word.strong!.split("/").at(-1)!]![language];
        expect(gloss).toBeTruthy();
        expect(
          button.findAllByType("span").map((text) => text.children.join("")),
        ).toEqual([originals[index], gloss!]);
        button.props.onPress();
        expect(onWordPress).toHaveBeenLastCalledWith(word);
      }
    }
    state.translationOnly = true;
    expect(await render(glosses)).toHaveLength(0);
    await act(async () => tree.unmount());
  });
}
