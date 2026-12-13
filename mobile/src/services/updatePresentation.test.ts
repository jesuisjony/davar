import { describe, expect, test } from "bun:test";
import { updatePresentation } from "./updatePresentation";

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
