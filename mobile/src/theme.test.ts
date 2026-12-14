import { describe, expect, mock, test } from "bun:test";

mock.module("react-native", () => ({
  I18nManager: { isRTL: false },
  Platform: {
    OS: "ios",
    select: (spec: { ios?: unknown; default?: unknown }) =>
      spec.ios ?? spec.default,
  },
}));

const { getColors, themeModeFromToggle } = await import("./theme");

describe("hebrew source color", () => {
  test("uses black in light and parchment in dark, distinct from translated text", () => {
    expect(getColors("light").textHebrew).toBe("#000000");
    expect(getColors("dark").textHebrew).toBe("#d5c4a1");
    expect(getColors("dark").textHebrew).not.toBe(
      getColors("dark").textPrimary,
    );
  });
});

function channel(hex: string): number[] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function luminance(hex: string): number {
  const linear = channel(hex).map((part) => {
    const s = part / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrast(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
    (a, b) => b - a,
  );
  return (lighter! + 0.05) / (darker! + 0.05);
}

describe("commentary ask field", () => {
  test("is darker than the chat background and keeps text readable", () => {
    for (const mode of ["light", "dark"] as const) {
      const colors = getColors(mode);
      expect(luminance(colors.askField)).toBeLessThan(luminance(colors.background));
      expect(contrast(colors.textPrimary, colors.askField)).toBeGreaterThan(7);
      expect(contrast(colors.askPlaceholder, colors.askField)).toBeGreaterThan(4.5);
    }
  });
});

describe("themeModeFromToggle", () => {
  test("maps the switch to an absolute theme mode", () => {
    expect(themeModeFromToggle(true)).toBe("dark");
    expect(themeModeFromToggle(false)).toBe("light");
  });
});
