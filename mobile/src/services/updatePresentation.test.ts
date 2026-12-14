import { describe, expect, test } from "bun:test";
import { formatUpdateMetadata, updatePresentation } from "./updatePresentation";

describe("update actions", () => {
  test("dismissal hides the banner but keeps Restart in Settings", () => {
    expect(updatePresentation("ready").showBanner).toBe(true);
    expect(updatePresentation("ready", true)).toEqual({
      showBanner: false,
      action: "restart",
      buttonKey: "settings.updates.ready",
      busy: false,
      messageKey: null,
    });
  });

  for (const status of ["checking", "downloading"] as const) {
    test(`${status} replaces Check with a disabled progress label`, () => {
      expect(updatePresentation(status)).toMatchObject({
        showBanner: false,
        busy: true,
        buttonKey: `settings.updates.${status}`,
        messageKey: null,
      });
    });
  }

  for (const status of ["idle", "upToDate", "error"] as const) {
    test(`${status} allows checking again and shows any result inline`, () => {
      expect(updatePresentation(status)).toEqual({
        showBanner: false,
        busy: false,
        action: "check",
        buttonKey: "settings.updates.check",
        messageKey: status === "idle" ? null : `settings.updates.${status}`,
      });
    });
  }
});

describe("Settings version footer", () => {
  const updates = {
    runtimeVersion: "1.0.5",
    channel: "production",
    updateId: "1d08dfdf",
    isEmbeddedLaunch: false,
  };
  const options = {
    appVersion: "1.0.1",
    runtimeLabel: "runtime",
    embeddedLabel: "Embedded build",
    isRTL: false,
  };

  test("shows the downloaded update's short ID", () => {
    expect(formatUpdateMetadata(updates, options).footer).toBe(
      "Davar 1.0.1 · runtime 1.0.5 · production · 1d08dfdf",
    );
  });

  test("an embedded launch overrides an available update ID", () => {
    const embedded = { ...updates, isEmbeddedLaunch: true };
    expect(formatUpdateMetadata(embedded, options).footer).toBe(
      "Davar 1.0.1 · runtime 1.0.5 · production · Embedded build",
    );
  });

  test("uses placeholders and the embedded label for missing metadata", () => {
    const missing = {
      ...updates,
      runtimeVersion: null,
      channel: null,
      updateId: null,
    };
    expect(formatUpdateMetadata(missing, options).footer).toBe(
      "Davar 1.0.1 · runtime — · — · Embedded build",
    );
  });

  test("isolates left-to-right values in Hebrew", () => {
    const hebrew = { ...options, runtimeLabel: "סביבת ריצה", isRTL: true };
    expect(formatUpdateMetadata(updates, hebrew).footer).toBe(
      "\u2066Davar 1.0.1\u2069 · סביבת ריצה \u20661.0.5\u2069 · \u2066production\u2069 · \u20661d08dfdf\u2069",
    );
  });
});
