import { expect, mock, test } from "bun:test";
import en from "../../../../locales/en.json";
import es from "../../../../locales/es.json";
import fr from "../../../../locales/fr.json";
import he from "../../../../locales/he.json";
import { asset } from "@/scripts/staticTestAsset";
import { act, createElement } from "react";
import { create, type ReactTestRenderer } from "react-test-renderer";
import { interlinearFixtures } from "@davar/shared/interlinearFixtures";
import { greekLexiconShardPath, greekStrongFamily } from "@davar/shared/greekBesorah";
import { lexiconEntryAssetPath } from "@davar/shared/staticDataPaths";

const state = {
  language: "fr",
  themeMode: "light",
  hebrewFontScale: 1,
  showNikud: true,
  showCantillation: true,
};

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
mock.module("react-native", () => ({
  Platform: { OS: "ios", select: (styles: { ios: object }) => styles.ios },
  Alert: {},
  ToastAndroid: {},
  I18nManager: {},
  StyleSheet: { create: (styles: object) => styles },
  useWindowDimensions: () => ({ width: 390, height: 844 }),
  Text: "span",
  View: "div",
  Pressable: "button",
}));
mock.module("expo-router", () => ({ router: {} }));
mock.module("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));
mock.module("@gorhom/bottom-sheet", () => ({
  default: "section",
  BottomSheetScrollView: "main",
  BottomSheetBackdrop: "div",
}));
mock.module("./ContextualRelatedSection", () => ({
  ContextualRelatedSection: () => null,
}));
mock.module("@/src/store/useAppStore", () => ({
  useAppStore: (select: (value: typeof state) => unknown) => select(state),
}));
const shards = new Map<string, object>();
const requests: Promise<unknown>[] = [];
mock.module("@/src/services/api", () => ({
  staticDataRequest: (path: string) => {
    const request = shards.has(path) ? Promise.resolve(shards.get(path)) : asset(path);
    requests.push(request);
    return request;
  },
}));
mock.module("@/src/services/database", () => ({
  fetchLexiconEntry: async () => null,
  fetchSourceLexiconEntry: async () => null,
  fetchPrefixEntry: async () => null,
}));

const { WordAnalysisBottomSheet } = await import("./WordAnalysisBottomSheet");

const related = { en: "Related:", es: "Relacionado:", fr: "Apparenté :", he: "קשור:" };
const more = { en: "More information", es: "Más información", fr: "En savoir plus", he: "מידע נוסף" };
const headings = {
  he: "גזרון",
  en: "Derivation",
  es: "Derivación",
  fr: "Étymologie / Dérivation",
};
for (const [language, source_language, strong, meaning, transliterations, expected] of [
  ["en", "hebrew", "H7225", "Beginning"],
  ["es", "hebrew", "H7225", "Principio"],
  ["en", "greek", "G3056", "Word"],
  ["es", "greek", "G3056", "Palabra"],
  ["he", "greek", "G3056", ["מילה", "הדבר"]],
  [
    "fr", "hebrew", "H7225", "Commencement",
    { translit_en: "reshit", translit_es: "reshít", translit_he: "ראשית" },
    "reshit",
  ],
  [
    "fr", "greek", "G3056", "Mot",
    { translit_es: "lógos", translit_he: "לוגוס" },
    "lógos",
  ],
  ["fr", "greek", "G1510", "Être", {}, "eimi"],
] as const) {
  test(`${language} word analysis shows the published definition and derivation for ${strong}`, async () => {
    state.language = language;
    const greek = source_language === "greek";
    const path = greek
      ? greekLexiconShardPath(strong)
      : lexiconEntryAssetPath(strong);
    const entry = (await asset(path))[strong];
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        createElement(WordAnalysisBottomSheet, {
          word: {
            text: entry.lemma ?? entry.hebrew,
            strong: greek ? strong : `Hb/${strong}`,
            prefixes: greek ? undefined : ["Hb"],
            source_language,
            position: 0,
            ...transliterations,
          },
        }),
      );
    });
    await act(async () => {
      while (requests.length) {
        await Promise.all(requests.splice(0));
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
    });
    const header = tree.root.findByProps({ testID: "word-card-header" });
    const [word] = header.findAllByType("span");
    expect(Object.assign({}, ...word.props.style).writingDirection).toBe(
      greek ? "ltr" : "rtl",
    );
    const texts = tree.root
      .findAllByType("span")
      .flatMap((node) => node.children);
    for (const sense of [meaning].flat()) expect(texts).toContain(sense);
    expect(texts).toContain(headings[language]);
    const occurrences = { en: "Instances", es: "Instancias", fr: "Occurrences", he: "מופעים" };
    expect(texts).toContain(occurrences[language]);
    expect({ en, es, fr, he }[language].navigation.instances).toBe(occurrences[language]);
    if (strong === "H7225") {
      expect(texts).toContain({ en: "Because of", es: "A causa de", fr: "À cause de" }[language]);
      expect(entry.derivation).toBe("from the same as H7218");
      expect(texts).toContain({
        en: "from the same as H7218",
        es: "Del mismo origen que H7218",
        fr: "De la même origine que H7218",
      }[language]);
      if (language !== "en") expect(texts).not.toContain(entry.derivation);
    } else {
      expect(texts).toContain(entry.derivation.replace(/^Related:/, related[language]));
    }
    if (strong === "G3056") expect(texts).toContain(more[language]);
    await act(async () => tree.unmount());
    if (expected) expect(texts).toContain(expected);
  });
}

test("the contextual gloss leads the card and the matching sense leads the numbered list", async () => {
  state.language = "en";
  const detail = "A longer explanation of the word in this particular construction belongs with the study material.";
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      createElement(WordAnalysisBottomSheet, {
        contextualGloss: "Word",
        word: {
          text: "λόγος",
          source_language: "greek",
          position: 1,
          meanings: ["Speech", "Word", "word.", detail],
        },
      }),
    );
  });
  const texts = () => tree.root.findAllByType("span").map((node) => node.children.join(""));
  const content = texts();
  expect(content.indexOf("Word")).toBeGreaterThan(content.indexOf("λόγος"));
  expect(content.indexOf("Word")).toBeLessThan(content.indexOf("1."));
  expect(content.slice(content.indexOf("1."), content.indexOf("1.") + 4)).toEqual([
    "1.", "Word", "2.", "Speech",
  ]);
  expect(content).not.toContain("3.");
  expect(content).not.toContain(detail);
  const expand = tree.root.findByProps({ children: more.en });
  await act(async () => expand.parent!.props.onPress());
  expect(texts()).toContain(detail);
  await act(async () => tree.unmount());
});

for (const { asset: row, entry, expected, excluded, language, highlighted } of interlinearFixtures) {
  const { strong } = entry;
  test(`interlinear ${language} card lists ${strong} meanings in dictionary order`, async () => {
    state.language = language;
    const greek = entry.sourceLanguage === "greek";
    const family = greek ? greekStrongFamily(strong) : strong;
    shards.set(lexiconEntryAssetPath(family), { [family]: { ...row, occurrences_count: 0 } });
    if (greek) {
      shards.set(greekLexiconShardPath(family), {
        [strong]: {
          strong,
          lemma: entry.lemma,
          instances: [{ book: "John", chapter: 1, verse: 1, index: 0 }],
        },
      });
    }
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(createElement(WordAnalysisBottomSheet, {
        readingMode: "interlinear",
        contextualGloss: entry.contextual?.gloss,
        word: {
          position: 0,
          text: entry.surface ?? entry.lemma,
          strong,
          morph: entry.morph?.code,
          source_language: greek ? "greek" : "hebrew",
          translit_en: entry.transliteration,
          translit_es: entry.transliteration,
        },
      }));
    });
    shards.clear();
    await Promise.all(requests.splice(0));
    const texts = () => tree.root.findAllByType("span").map(node => node.children.join(""));
    const header = tree.root.findByProps({ testID: "word-card-header" })
      .findAllByType("span").map(node => node.children.join(""));
    expect(header).toContain(strong);
    if (entry.morph) expect(header).toContain(entry.morph.label);
    if (entry.sourceLanguage === "aramaic") expect(header).toContain("Arameo");
    if (entry.contextual) {
      expect(header).toContain("En este versículo:");
      expect(texts().filter(text => text === entry.contextual?.gloss)).toHaveLength(1);
    } else {
      expect(tree.root.findAllByProps({ testID: "word-card-gloss" })).toHaveLength(0);
    }
    if (strong === "H7462") expect(header).not.toContain("Ser un amigo especial");
    const rows = tree.root.findAllByProps({ testID: "word-card-sense" });
    expect(rows.map(row => row.findAllByType("span")[1].children.join(""))).toEqual(expected);
    if (highlighted) {
      const accents = rows.map(row => Object.assign({}, ...row.props.style).borderStartColor);
      expect(accents.filter(color => color !== "transparent")).toHaveLength(1);
      expect(accents[expected.indexOf(highlighted)]).not.toBe("transparent");
    }
    for (const text of excluded ?? []) expect(texts().join(" ")).not.toContain(text);
    if (strong === "H430") {
      const more = tree.root.findByProps({ children: "Ver más sentidos (1)" });
      await act(async () => more.parent!.props.onPress());
      expect(texts()).toContain("Magistrado");
    }
    if (strong === "G3056" && language === "es") {
      const more = tree.root.findByProps({ children: "Más información" });
      await act(async () => more.parent!.props.onPress());
      expect(texts().join(" ")).toContain("Detalle extenso");
    }
    await act(async () => tree.unmount());
  });
}

test("interlinear proper names without definitions keep a localized empty message", async () => {
  state.language = "es";
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(createElement(WordAnalysisBottomSheet, {
      readingMode: "interlinear",
      contextualGloss: "De David",
      word: { position: 0, text: "דָּוִד", morph: "HNp" },
    }));
  });
  const texts = tree.root.findAllByType("span").map(node => node.children.join(""));
  expect(texts).toContain("Definición no disponible · Nombre propio");
  await act(async () => tree.unmount());
});
