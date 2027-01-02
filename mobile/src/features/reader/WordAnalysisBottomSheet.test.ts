import { expect, mock, test } from "bun:test";
import en from "../../../../locales/en.json";
import es from "../../../../locales/es.json";
import fr from "../../../../locales/fr.json";
import he from "../../../../locales/he.json";
import { asset } from "@/scripts/staticTestAsset";
import { act, createElement } from "react";
import { create, type ReactTestRenderer } from "react-test-renderer";
import { normalWordFixtures } from "@davar/shared/normalWordFixtures";
import { interlinearFixtures } from "@davar/shared/interlinearFixtures";
import { greekLexiconShardPath, greekStrongFamily } from "@davar/shared/greekBesorah";
import { lexiconEntryAssetPath } from "@davar/shared/staticDataPaths";
import { lxxPath } from "@davar/shared/lxx";

const state = {
  language: "fr",
  themeMode: "light",
  hebrewFontScale: 1,
  showNikud: true,
  showQumran: true,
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
    expect(tree.root.findAllByProps({ testID: "word-card-derivation" })).toHaveLength(0);
    await act(async () => tree.root.findByProps({ children: more[language] }).parent!.props.onPress());
    const texts = tree.root
      .findAllByType("span")
      .flatMap((node) => node.children);
    for (const sense of [meaning].flat()) expect(texts).toContain(sense);
    expect(texts).toContain(headings[language]);
    const occurrences = { en: "Instances", es: "Instancias", fr: "Occurrences", he: "מופעים" };
    expect(texts).toContain(occurrences[language]);
    expect({ en, es, fr, he }[language].navigation.instances).toBe(occurrences[language]);
    if (strong === "H7225") {
      const labels = { en, es, fr, he }[language].wordCard;
      expect(texts.slice(texts.indexOf(labels.preposition), texts.indexOf(labels.root))).not.toContain(strong);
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

test("Greek cards show Septuagint equivalents only for mapped words in the Gospels", async () => {
  state.language = "es";
  shards.set(lxxPath, {
    G3056: [
      { id: "H1697", lemma: "דָּבָר", transliteration: "davar", en: "speech", es: "discurso", count: 668 },
    ],
  });
  const card = (currentVerseId: string, strong: string) =>
    createElement(WordAnalysisBottomSheet, {
      currentVerseId,
      word: { position: 0, text: strong === "G3056" ? "λόγος" : "ἦν", strong, source_language: "greek" },
    });
  let tree!: ReactTestRenderer;
  const texts = () => tree.root.findAllByType("span").map(node => node.children.join(""));
  const heading = "Equivalentes hebreos (Septuaginta)";
  await act(async () => { tree = create(card("john-1-1", "G3056")); });
  expect(texts()).toEqual(expect.arrayContaining([heading, "דָּבָר", "davar", "H1697", "discurso", "668"]));
  expect(tree.root.findByProps({ children: "דָּבָר" }).props.style.writingDirection).toBe("rtl");
  await act(async () => tree.update(card("romans-1-1", "G3056")));
  expect(texts()).not.toContain(heading);
  await act(async () => tree.update(card("john-1-1", "G1510")));
  expect(texts()).not.toContain(heading);
  await act(async () => tree.unmount());
  shards.clear();
  await Promise.all(requests.splice(0));
});

test("normal mode keeps dictionary chips in order and the contextual gloss out of the header", async () => {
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
  const header = tree.root.findByProps({ testID: "word-card-header" });
  expect(header.findAllByType("span").map(node => node.children.join(""))).toEqual(["λόγος"]);
  expect(tree.root.findByProps({ testID: "word-card-gloss" }).children).toEqual(["Speech"]);
  expect(tree.root.findAllByProps({ testID: "word-card-sense" }).map(node => node.children.join(""))).toEqual(["Word"]);
  expect(texts()).not.toContain("1.");
  expect(texts()).not.toContain(detail);
  const expand = tree.root.findByProps({ children: more.en });
  await act(async () => expand.parent!.props.onPress());
  expect(texts()).toContain(detail);
  await act(async () => tree.unmount());
});

function loadFixture(entry: (typeof normalWordFixtures)[number]["entry"], row: object) {
  const { strong } = entry;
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
}

for (const { asset: row, entry, expected, excluded, language, highlighted } of interlinearFixtures) {
  const { strong } = entry;
  test(`interlinear ${language} card lists ${strong} meanings in dictionary order`, async () => {
    state.language = language;
    loadFixture(entry, row);
    const greek = entry.sourceLanguage === "greek";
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

for (const { asset: row, entry, expected, excluded, language } of normalWordFixtures) {
  test(`normal ${language} card shows dictionary chips for ${entry.strong}`, async () => {
    state.language = language;
    loadFixture(entry, row);
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(createElement(WordAnalysisBottomSheet, {
        readingMode: "normal",
        contextualGloss: "Context only",
        word: {
          position: 0,
          text: entry.surface ?? entry.lemma,
          strong: entry.strong,
          morph: entry.morph?.code,
          source_language: entry.sourceLanguage === "greek" ? "greek" : "hebrew",
          translit_es: entry.transliteration,
        },
      }));
    });
    shards.clear();
    await Promise.all(requests.splice(0));
    const texts = () => tree.root.findAllByType("span").map(node => node.children.join(""));
    const header = tree.root.findByProps({ testID: "word-card-header" })
      .findAllByType("span").map(node => node.children.join(""));
    expect(texts()).not.toContain("Context only");
    expect(header).toContain(entry.strong);
    if (entry.transliteration) expect(header[header.indexOf(entry.strong) + 1]).toBe(entry.transliteration);
    if (entry.morph) expect(header.at(-1)).toBe(entry.morph.label);
    expect(texts()).toContain(language === "he" ? "מופעים" : "Instancias");
    expect(texts()).toContain(language === "he" ? "משמעויות" : "Significados");
    if (language === "he") expect(texts()).toContain("באנגלית");
    expect(tree.root.findByProps({ testID: "word-card-gloss" }).children).toEqual([expected[0]]);
    const senses = tree.root.findAllByProps({ testID: "word-card-sense" });
    expect(senses.map(node => node.children.join(""))).toEqual(expected.slice(1));
    expect(senses.length).toBeLessThanOrEqual(8);
    for (const text of excluded) expect(texts().join(" ")).not.toContain(text);
    if (entry.strong === "G3056") {
      await act(async () => tree.root.findByProps({ children: more.es }).parent!.props.onPress());
      const preview = texts().find(text => text.startsWith("Detalle extenso"));
      expect(preview?.length).toBeLessThanOrEqual(600);
      expect(preview?.endsWith("…")).toBe(true);
      await act(async () => tree.root.findByProps({ children: "Ver más" }).parent!.props.onPress());
      expect(texts()).toContain(entry.detail[0].paragraphs.join("\n\n"));
    }
    await act(async () => tree.unmount());
  });
}

test("normal card switches between Qumran, Masoretic and instances", async () => {
  state.language = "es";
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(createElement(WordAnalysisBottomSheet, {
      word: {
        position: 0,
        text: "דבר",
        dssWord: "דברים",
        dssCommentaryEs: "Variante",
        meanings: ["Palabra"],
        instances: [{ verse: "Genesis 1:1", text: "דבר" }],
      },
    }));
  });
  const texts = () => tree.root.findAllByType("span").map(node => node.children.join(""));
  const press = (label: string) => act(async () => tree.root.findByProps({ children: label }).parent!.props.onPress());
  expect(texts()).toContain("Variante");
  await press("Masorético");
  expect(texts()).toContain("Palabra");
  expect(texts()).not.toContain("Variante");
  await press("Instancias");
  expect(texts()).toContain("Gén 1:1");
  await press("Qumrán");
  expect(texts()).toContain("Variante");
  await act(async () => tree.unmount());
});

test("interlinear fallback details expand on the Masoretic tab only", async () => {
  state.language = "es";
  const detail = "Una explicación detallada de esta palabra en el texto. ".repeat(15).trim();
  for (const path of [lexiconEntryAssetPath("H1697"), "dict/words.json", "dict/roots.json", "dict/custom_definitions.json"]) {
    shards.set(path, {});
  }
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(createElement(WordAnalysisBottomSheet, {
      readingMode: "interlinear",
      word: {
        position: 0,
        text: "דבר",
        strong: "H1697",
        dssWord: "דברים",
        dssCommentaryEs: "Variante",
        translit_es: "davar",
        instances: [{ verse: "Genesis 1:1", text: "דבר" }],
        meanings: ["Palabra", detail],
      },
    }));
  });
  shards.clear();
  await Promise.all(requests.splice(0));
  const texts = () => tree.root.findAllByType("span").map(node => node.children.join(""));
  const press = (label: string) => act(async () => tree.root.findByProps({ children: label }).parent!.props.onPress());
  expect(texts()).toContain("Variante");
  expect(texts()).not.toContain(more.es);
  expect(texts()).toContain("Definición no disponible");
  expect(texts()).not.toContain("davar");
  await press("Masorético");
  expect(texts()).toContain("Palabra");
  expect(texts()).toContain("davar");
  await press(more.es);
  const preview = texts().find(text => text.startsWith("Una explicación"));
  expect(preview?.endsWith("…")).toBe(true);
  expect(preview?.length).toBeLessThanOrEqual(600);
  await press("Ver más");
  expect(texts()).toContain(detail);
  await press("Instancias");
  expect(texts()).toContain("Gén 1:1");
  await press("Qumrán");
  expect(texts()).not.toContain("Instancias");
  expect(texts()).not.toContain("Gén 1:1");
  expect(texts()).toContain("Variante");
  expect(texts()).not.toContain(detail);
  expect(texts()).not.toContain(more.es);
  await act(async () => tree.unmount());
});

test("Hebrew normal header keeps the normalized dictionary transliteration", async () => {
  state.language = "he";
  const path = lexiconEntryAssetPath("H7225");
  const { H7225 } = await asset(path);
  shards.set(path, { H7225: { ...H7225, occurrences_count: 0 } });
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(createElement(WordAnalysisBottomSheet, {
      word: { position: 0, text: "ראשית", strong: "H7225", dssWord: "דבר" },
    }));
  });
  shards.clear();
  await Promise.all(requests.splice(0));
  expect(tree.root.findAllByProps({ children: "reshiyt" })).toHaveLength(0);
  await act(async () => tree.root.findByProps({ children: he.wordCard.masoretic }).parent!.props.onPress());
  const header = tree.root.findByProps({ testID: "word-card-header" })
    .findAllByType("span").map(node => node.children.join(""));
  expect(header.slice(1, 3)).toEqual(["H7225", "reshiyt"]);
  await act(async () => tree.unmount());
});

test("empty dictionary instances preserve the references on the selected word", async () => {
  state.language = "en";
  shards.set(lexiconEntryAssetPath("H7225"), {
    H7225: { strong_number: "H7225", definitions: [], occurrences_count: 0, instances: [] },
  });
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(createElement(WordAnalysisBottomSheet, {
      word: {
        position: 0,
        text: "ראשית",
        strong: "H7225",
        instances: [{ verse: "Genesis 1:1", text: "ראשית" }],
      },
    }));
  });
  shards.clear();
  await Promise.all(requests.splice(0));
  await act(async () => tree.root.findByProps({ children: "Instances" }).parent!.props.onPress());
  expect(tree.root.findAllByType("span").map(node => node.children.join(""))).toContain("Gen 1:1");
  await act(async () => tree.unmount());
});

test("switching from the Qumran reading restores the Masoretic transliteration", async () => {
  state.language = "en";
  const path = lexiconEntryAssetPath("H4725");
  const { H4725 } = await asset(path);
  shards.set(path, { H4725: { ...H4725, occurrences_count: 0 } });
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(createElement(WordAnalysisBottomSheet, {
      readingMode: "interlinear",
      word: {
        position: 7,
        text: "מָקוֹם",
        strong: "H4725",
        hasQumranVariant: true,
        dssWord: "מקוה",
        dss_translit_en: "mikveh",
        translit_en: "mikveh",
      },
    }));
  });
  shards.clear();
  await Promise.all(requests.splice(0));
  const header = () => tree.root.findByProps({ testID: "word-card-header" })
    .findAllByType("span").map(node => node.children.join(""));
  expect(header()).toContain("mikveh");
  await act(async () => tree.root.findByProps({ children: "Masoretic" }).parent!.props.onPress());
  expect(header()).toContain(H4725.translit_en);
  expect(header()).not.toContain("mikveh");
  await act(async () => tree.unmount());
});
