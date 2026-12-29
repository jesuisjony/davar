import { expect, mock, test } from "bun:test";
import { act, createElement } from "react";
import { create, type ReactTestRenderer } from "react-test-renderer";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const storage = new Map<string, string>([["davar.language", "en"]]);
mock.module("@davar/shared/greekBesorah", () => ({
  isGreekBesorahEnabled: () => true,
}));
mock.module("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => storage.get(key) ?? null,
    setItem: async (key: string, value: string) => storage.set(key, value),
  },
}));
mock.module("react-native", () => ({
  Platform: { OS: "ios", select: () => ({}) },
  I18nManager: {},
  StyleSheet: { create: (styles: unknown) => styles },
  Alert: {},
  ScrollView: "ScrollView",
  View: "View",
  Text: "Text",
  Pressable: "Pressable",
}));
mock.module("react-native-safe-area-context", () => ({
  SafeAreaView: "Safe",
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));
mock.module("expo-router", () => ({ router: {} }));
mock.module("lucide-react-native", () => ({
  ChevronLeft: "Left",
  ChevronRight: "Right",
}));
mock.module("@/src/components/SettingsResources", () => ({
  SettingsResources: "Resources",
}));
mock.module("@/src/components/SettingsUpdatePill", () => ({
  SettingsUpdatePill: "Updates",
}));
mock.module("@/src/components/ui/PillToggle", () => ({ PillToggle: "Toggle" }));
mock.module("@/src/components/ui/SettingsDropdown", () => ({
  SettingsDropdown: "Dropdown",
}));
const session = {
  account: { providers: ["google"], settings: {} },
  refresh: mock(),
};
mock.module("@/src/features/account/session", () => ({
  useSession: Object.assign(
    (select: (state: typeof session) => unknown) => select(session),
    { getState: () => session },
  ),
  productApi: {
    authenticated: () => true,
    request: async (
      _path: string,
      { body }: { body: { settings: object } },
    ) => {
      session.account.settings = body.settings;
    },
  },
}));
mock.module("@/src/features/account/DeleteAccount", () => ({
  DeleteAccount: "Delete",
}));
mock.module("@/src/features/account/SignIn", () => ({ SignIn: "SignIn" }));
mock.module("@/src/features/product/ui", () => ({
  Action: "Action",
  Card: "Card",
  Copy: "Copy",
}));
mock.module("@/src/features/product/useProductCapabilities", () => ({
  useProductCapabilities: () => ({ capabilities: { flags: {} } }),
}));
mock.module("@/src/features/calendar/useCalendar", () => ({
  useCalendar: () => ({}),
  useCalendarLifecycle: mock(),
}));
mock.module("@/hooks/useNetworkStatus", () => ({ useNetworkStatus: mock() }));
mock.module("@/src/services/database", () => ({ initializeDatabase: mock() }));
mock.module("@/src/services/offlineSync", () => ({
  getAllLocalBundleVersions: async () => ({}),
  fetchRemoteBundleVersions: mock(),
}));

const { useAppStore } = await import("@/src/store/useAppStore");
const { AccountControls } = await import(
  "@/src/features/account/AccountControls"
);
const { AppProvider } = await import("./AppProvider");
const { default: Settings } = await import("../../app/(tabs)/settings");

test("Interlinear follows Gospel language and survives restarting the app", async () => {
  let tree: ReactTestRenderer;
  const mount = async () => {
    await act(async () => {
      tree = create(createElement(AppProvider, null, createElement(Settings)));
    });
  };
  const interlinear = () =>
    tree.root.findByProps({ label: "Interlinear" }).props;
  await mount();
  const labels = tree!.root
    .findAll((node) => !!node.props.label)
    .map((node) => node.props.label);
  const gospel = labels.indexOf("Gospel language");
  expect(gospel).toBeGreaterThanOrEqual(0);
  expect(labels[gospel + 1]).toBe("Interlinear");
  expect(interlinear().value).toBe(false);
  await act(async () => {
    interlinear().onChange(true);
  });
  await act(async () => tree.unmount());
  useAppStore.setState(useAppStore.getInitialState(), true);
  await mount();
  expect(interlinear().value).toBe(true);
  await act(async () => {
    useAppStore.getState().setTranslationOnly(true);
  });
  expect(interlinear().disabled).toBe(true);
  await act(async () => tree.unmount());
});

test("saving and restoring account preferences includes Interlinear", async () => {
  let tree: ReactTestRenderer;
  await act(async () => {
    tree = create(createElement(AccountControls));
  });
  const press = async (label: string) => {
    await act(async () => {
      tree.root.findByProps({ label }).props.onPress();
    });
  };
  const { setInterlinear } = useAppStore.getState();
  setInterlinear(true);
  await press("Save reading settings to account");
  setInterlinear(false);
  await press("Load reading settings from account");
  expect(useAppStore.getState().interlinear).toBe(true);
  await act(async () => tree.unmount());
});
