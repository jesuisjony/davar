import { beforeEach, expect, mock, spyOn, test } from "bun:test";
import { createElement } from "react";
import type { AppState } from "../store/useAppStore";
import type { UpdateStatus } from "../services/updates";

const { renderToStaticMarkup } = import.meta.require("react-dom/server");
const native = import.meta.require("react-native-web");
mock.module("react-native", () => native);
mock.module("react-native-safe-area-context", () => ({
  SafeAreaView: native.View,
}));
mock.module("../../assets/images/android-icon-monochrome.png", () => ({
  uri: "logo.png",
}));
mock.module("@react-native-async-storage/async-storage", () => ({
  default: {},
}));
let status: UpdateStatus = "available";
mock.module("@/src/providers/UpdatesProvider", () => ({
  useUpdates: () => ({
    status,
    enabled: true,
    skipsReady: true,
    skippedIds: [],
    offeredUpdateId: "new",
  }),
}));

const { useAppStore: store } = await import("../store/useAppStore");
mock.module("@/src/store/useAppStore", () => ({
  useAppStore: (select: (state: AppState) => unknown) =>
    select(store.getState()),
}));
const { UpdatePrompt } = await import("./UpdatePrompt");
const { getColors } = await import("../theme");

beforeEach(() => {
  status = "available";
  store.setState(store.getInitialState(), true);
});

function render() {
  return renderToStaticMarkup(createElement(UpdatePrompt));
}

test("shows the brand mark and a localized update action in both themes", () => {
  for (const themeMode of ["light", "dark"] as const) {
    for (const [language, label] of [
      ["es", "Actualizar Davar"],
      ["en", "Update Davar"],
      ["fr", "Mettre à jour Davar"],
      ["he", "עדכון דבר"],
    ] as const) {
      store.setState({ themeMode, language, usesDeviceLanguage: false });
      const html = render();
      expect(html).toContain(label);
      expect(html).toContain(getColors(themeMode).primaryDeep);
    }
  }
});

test("a Portuguese device follows an explicit language choice", () => {
  const defaults = new Intl.DateTimeFormat().resolvedOptions();
  const locale = spyOn(
    Intl.DateTimeFormat.prototype,
    "resolvedOptions",
  ).mockReturnValue({
    ...defaults,
    locale: "pt-BR",
  });
  try {
    store.setState({ usesDeviceLanguage: true, language: "en" });
    expect(render()).toContain("Atualizar o Davar");
    store.getState().setLanguage("en");
    expect(render()).toContain("Update Davar");
  } finally {
    locale.mockRestore();
  }
});

test("both actions lock during download and the ready action offers a restart", () => {
  store.setState({ language: "en", usesDeviceLanguage: false });
  status = "downloading";
  const html = render();
  expect(html).toContain("Updating…");
  expect(html.match(/aria-disabled="true"/g)).toHaveLength(2);
  expect(html).toContain('role="progressbar"');
  status = "ready";
  expect(render()).toContain("Restart Davar");
});
