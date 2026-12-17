import { describe, expect, test } from "bun:test";
import { translate } from "../i18n/useTranslation";
import {
  formatUpdateMetadata,
  rememberSkippedUpdate,
  shouldShowUpdatePrompt,
  updatePresentation,
} from "./updatePresentation";

describe("update actions", () => {
  test("an available update uses Update, and a downloaded one still restarts", () => {
    expect(updatePresentation("available")).toEqual({
      action: "apply",
      buttonKey: "settings.updates.prompt.update",
      busy: false,
      messageKey: null,
    });
    expect(updatePresentation("ready")).toEqual({
      action: "restart",
      buttonKey: "settings.updates.ready",
      busy: false,
      messageKey: null,
    });
  });

  test("the prompt shows for a new update and stays hidden after that id is skipped", () => {
    const offer = {
      enabled: true,
      online: true,
      status: "available" as const,
      updateId: "update-a",
      skippedIds: [] as string[],
    };
    expect(shouldShowUpdatePrompt(offer)).toBe(true);
    const skipped = rememberSkippedUpdate(offer.skippedIds, "update-a");
    expect(shouldShowUpdatePrompt({ ...offer, skippedIds: skipped })).toBe(
      false,
    );
    expect(
      shouldShowUpdatePrompt({
        ...offer,
        updateId: "update-b",
        skippedIds: skipped,
      }),
    ).toBe(true);
    expect(shouldShowUpdatePrompt({ ...offer, online: false })).toBe(false);
    expect(shouldShowUpdatePrompt({ ...offer, enabled: false })).toBe(false);
    expect(shouldShowUpdatePrompt({ ...offer, updateId: null })).toBe(false);
    expect(shouldShowUpdatePrompt({ ...offer, status: "upToDate" })).toBe(
      false,
    );
    expect(shouldShowUpdatePrompt({ ...offer, status: "error" })).toBe(false);
    expect(
      shouldShowUpdatePrompt({
        ...offer,
        status: "downloading",
        skippedIds: skipped,
      }),
    ).toBe(false);
  });

  test("the prompt copy exists in English, Spanish, French and Hebrew", () => {
    for (const language of ["en", "es", "fr", "he"] as const) {
      for (const key of [
        "title",
        "message",
        "update",
        "skip",
        "updating",
        "restart",
        "logo",
      ]) {
        const value = translate(language, `settings.updates.prompt.${key}`);
        expect(value).not.toBe(`settings.updates.prompt.${key}`);
        expect(value.length).toBeGreaterThan(0);
      }
    }
    expect(translate("en", "settings.updates.prompt.message")).toContain(
      "few seconds",
    );
    expect(translate("es", "settings.updates.prompt.update")).toBe(
      "Actualizar",
    );
    expect(translate("he", "settings.updates.prompt.skip")).toBe("דלג");
  });

  for (const status of ["checking", "downloading"] as const) {
    test(`${status} replaces Check with a disabled progress label`, () => {
      expect(updatePresentation(status)).toMatchObject({
        busy: true,
        buttonKey: `settings.updates.${status}`,
        messageKey: null,
      });
    });
  }

  for (const status of ["idle", "upToDate", "error"] as const) {
    test(`${status} allows checking again and shows any result inline`, () => {
      expect(updatePresentation(status)).toEqual({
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
