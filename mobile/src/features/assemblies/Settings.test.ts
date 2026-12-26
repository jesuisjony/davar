import { ProductApiError } from "@davar/shared/productClient";
import { afterEach, expect, mock, test } from "bun:test";
import { act, createElement, type ReactElement } from "react";
import { create, type ReactTestRenderer } from "react-test-renderer";
import {
  SIGN_IN_PROVIDERS,
  type Account,
} from "@davar/shared/productContracts";
import en from "../../../../locales/en.json";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
mock.module("react-native", () => ({
  Platform: { OS: "ios" },
  I18nManager: {},
  ScrollView: "ScrollView",
  ActivityIndicator: "Spinner",
  Modal: "Modal",
  Switch: "Switch",
  View: "View",
  Text: "span",
  Pressable: "Pressable",
  TextInput: "input",
}));
mock.module("react-native-safe-area-context", () => ({
  SafeAreaView: "Safe",
  useSafeAreaInsets: mock(),
}));
mock.module("expo-linear-gradient", () => ({ LinearGradient: "Gradient" }));
mock.module("expo-web-browser", () => ({}));
mock.module("react-native-svg", () => ({ default: "Svg", Path: "Path" }));
mock.module("lucide-react-native", () => ({
  Check: "Check",
  ChevronLeft: "Left",
  ChevronRight: "Right",
  X: "X",
  CircleCheck: "Check",
}));
mock.module("@/src/store/useAppStore", () => ({
  useAppStore: (select: (state: object) => unknown) =>
    select({ language: "en", themeMode: "light" }),
}));
mock.module("../product/useProductCapabilities", () => ({
  useProductCapabilities: () => ({
    capabilities: { flags: { account_sign_in: true } },
  }),
}));
const refresh = mock(async () => {});
const request = mock(async (path: string): Promise<unknown> => {
  if (path === "/auth/providers") {
    return {
      providers: SIGN_IN_PROVIDERS.map((id) => ({ id, available: true })),
    };
  }
  if (path === "/auth/email/start") return { email_sent: true };
  return { available: true };
});
mock.module("../account/session", () => ({
  productApi: { request },
  completeSignIn: mock(),
  useSession: (select: (state: object) => unknown) => select({ refresh }),
}));

const { SignIn } = await import("../account/SignIn");
let tree: ReactTestRenderer;
async function render(element: ReactElement) {
  await act(async () => {
    tree = create(element);
  });
}
afterEach(async () => {
  await act(async () => tree?.unmount());
  request.mockClear();
  refresh.mockClear();
});

function press(accessibilityLabel: string) {
  const button = tree.root.findByProps({ accessibilityLabel });
  expect(button.props.disabled).toBeFalsy();
  return act(async () => {
    await button.props.onPress();
  });
}

function change(value: string) {
  return act(async () =>
    tree.root.findByType("input").props.onChangeText(value),
  );
}

function labels() {
  return tree.root.findAllByType("span").flatMap((node) => node.children);
}

test("linked methods stay visible and email opens inline on demand", async () => {
  await render(createElement(SignIn, { linkedProviders: ["google", "email"] }));
  expect(labels()).toContain("Google");
  expect(labels()).not.toContain("Telegram");
  expect(labels().filter((label) => label === "Linked")).toHaveLength(2);
  expect(tree.root.findAllByType("input")).toHaveLength(0);
  await press("Connect Apple");
  expect(request).toHaveBeenCalledWith(
    "/auth/apple/start",
    expect.objectContaining({
      method: "POST",
      public: false,
      body: expect.objectContaining({ link: true }),
    }),
  );
  await press("Change email");
  await change("sample@example.test");
  await press(en.settings.account.emailAction);
  expect(labels()).toContain(en.settings.account.emailSent);
});

test("signed-out users see the sign-in description and email immediately", async () => {
  await render(createElement(SignIn));
  expect(labels()).toContain(en.settings.account.description);
  expect(tree.root.findByProps({ testID: "sign-in-email" })).toBeDefined();
});

const { SettingsProfile } = await import("./SettingsProfile");
const account: Account = {
  id: "fixture",
  display_name: "Sample",
  providers: ["email"],
  profile: { city: "Salta", experience: "starting", birth_date: "1990-01-01" },
  admitted: true,
  onboarding_complete: true,
  leader_verified: false,
  settings: {},
  settings_version: 0,
  consultations_remaining: 0,
  discoverable: false,
  contact_visible: false,
};
function profile(current = account) {
  return render(
    createElement(SettingsProfile, {
      account: current,
      busy: false,
      run: (action) => action(),
    }),
  );
}

test("profile displays saved values and keeps Starting read-only", async () => {
  await profile();
  expect(labels()).toEqual(
    expect.arrayContaining([
      "Sample",
      "Salta",
      "Not set",
      "Starting",
      "1990-01-01",
      en.assemblies.v2.settings.pathNote,
    ]),
  );
  expect(
    tree.root.findAllByProps({ accessibilityLabel: "Edit Experience" }),
  ).toHaveLength(0);
});

test("a taken name stays editable until an available name saves", async () => {
  await profile();
  await press("Edit Name");
  await change("Taken");
  request.mockResolvedValueOnce({ available: false });
  await press("Save");
  expect(labels()).toContain(en.assemblies.v2.settings.nameTaken);
  expect(request).toHaveBeenCalledTimes(1);
  await change("  Available  ");
  await press("Save");
  expect(request).toHaveBeenCalledWith("/account/name-availability", {
    method: "POST",
    body: { display_name: "Available" },
  });
  expect(request).toHaveBeenCalledWith("/account", {
    method: "PATCH",
    body: { display_name: "Available" },
  });
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(labels()).toContain("Saved");
});

test("a rejected leader change shows the reason and can be cancelled", async () => {
  await profile({
    ...account,
    profile: { experience: "experienced", gender: "female" },
  });
  await press("Edit Experience");
  await press("Leader");
  request.mockRejectedValueOnce(
    new ProductApiError("female_leader_forbidden", 400),
  );
  await press("Save");
  expect(request).toHaveBeenCalledWith("/account", {
    method: "PATCH",
    body: { profile: { experience: "leader" } },
  });
  expect(labels()).toContain(en.assemblies.v2.settings.femaleLeader);
  await press("Cancel");
  expect(labels()).toContain("Experienced");
  expect(refresh).not.toHaveBeenCalled();
});

test("birth dates must be calendar dates before saving", async () => {
  await profile();
  await press("Edit Birth date");
  await change("2001-02-29");
  expect(
    tree.root.findByProps({ accessibilityLabel: "Save" }).props.disabled,
  ).toBe(true);
  await change("2000-02-29");
  await press("Save");
  expect(request).toHaveBeenCalledWith("/account", {
    method: "PATCH",
    body: { profile: { birth_date: "2000-02-29" } },
  });
});
