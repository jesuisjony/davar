import { expect, mock, test } from "bun:test";
import { createElement, type ReactNode } from "react";

const { renderToStaticMarkup } = import.meta.require("react-dom/server");

let rtl = false;
mock.module("expo-constants", () => ({ default: {} }));
mock.module("../account/session", () => ({ productApi: {} }));
mock.module("../product/ui", () => ({
  useProductStyle: () => ({ colors: {}, rtl }),
}));
mock.module("@/src/i18n/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key, language: "en" }),
  translate: (language: string, key: string) => `${language}:${key}`,
}));
mock.module("react-native", () => ({
  Platform: { select: ({ ios }: { ios: unknown }) => ios },
  StyleSheet: { create: Object, flatten: (style: unknown) => style },
  View: ({ children }: { children: ReactNode }) => createElement("div", null, children),
  Linking: {},
  TouchableWithoutFeedback: "a",
  AccessibilityInfo: {},
  Animated: {},
  Easing: {},
  Modal: "div",
  Pressable: ({ accessibilityLabel }: { accessibilityLabel: string }) =>
    createElement("button", { "aria-label": accessibilityLabel }),
  ScrollView: "div",
  TextInput: "input",
  Text: ({
    children,
    style,
    selectable,
  }: {
    children: ReactNode;
    style: { fontWeight?: string };
    selectable?: boolean;
  }) =>
    style?.fontWeight === "bold"
      ? createElement("strong", null, children)
      : selectable
        ? createElement("span", null, children)
        : children,
}));
mock.module("react-native-fit-image", () => ({ default: "img" }));
mock.module("@react-native-masked-view/masked-view", () => ({
  default: "div",
}));
mock.module("expo-linear-gradient", () => ({ LinearGradient: "div" }));
mock.module("lucide-react-native", () => ({
  ArrowUp: "i",
  BookOpen: "i",
  Check: "i",
  ChevronDown: "i",
  Copy: "i",
  ExternalLink: "i",
  Lock: "i",
  MessageSquare: "i",
  ThumbsDown: "i",
  ThumbsUp: "i",
  Pencil: "i",
  RefreshCw: "i",
  Square: "i",
  X: "i",
}));

const { Answer, Question, Suggestions, SourceSheet } = await import("./CommentaryChat");

for (const direction of ["ltr", "rtl"]) {
  test(`suggestions stack on the question side in ${direction}`, () => {
    rtl = direction === "rtl";
    const suggestions = Suggestions({
      label: "Questions",
      items: [{ key: "Why?" }, { key: "How?" }],
      onPick: mock(),
    });
    expect(suggestions.props.style).toMatchObject({
      flexDirection: "column",
      alignItems: Question({ text: "Why?" }).props.style.alignItems,
    });
  });
}

test("follow-up chips use the answer language under an English UI", () => {
  const suggestions = Suggestions({
    label: "Suggested follow-ups",
    language: "es",
    items: [{ key: "commentaryChat.followUps.simpler" }],
    onPick: mock(),
  });
  expect(suggestions.props.children[0].props.accessibilityLabel).toBe(
    "es:commentaryChat.followUps.simpler",
  );
});

test("source sheets render mixed Hebrew emphasis in selectable text", () => {
  const sheet = SourceSheet({
    citation: {
      source_id: "study",
      source_url: "https://example.test",
      revision: "1",
      attribution: "Study",
      excerpt: "**(אל)** como poder, **(אלוה)**",
    },
    onClose: mock(),
    onOpen: mock(),
  });
  const excerpt = renderToStaticMarkup(sheet.props.children[0]);
  expect(excerpt).toContain(
    "<span><strong>(אל)</strong> como poder, <strong>(אלוה)</strong></span>",
  );
});

test("feedback appears only after a completed answer finishes revealing", () => {
  const answer = (state: "complete" | "failed", revealing = false) =>
    renderToStaticMarkup(
      createElement(Answer, {
        message: {
          id: "answer",
          role: "assistant",
          state,
          content: "Grounded answer",
          citations: [],
          generation: {},
        },
        reply: revealing
          ? { kind: "revealing", shown: 3, messageId: "answer" }
          : { kind: "idle" },
        onCite: mock(),
      }),
    );
  const complete = answer("complete");
  expect(complete).toContain("commentaryChat.feedbackUp");
  expect(complete).toContain("commentaryChat.feedbackDown");
  expect(complete).toContain("commentaryChat.feedbackNote");
  expect(answer("failed")).not.toContain("commentaryChat.feedback");
  expect(answer("complete", true)).not.toContain("commentaryChat.feedback");
});
