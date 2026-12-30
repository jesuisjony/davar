import { expect, mock, test } from "bun:test";
import { act, createElement } from "react";
import { create, type ReactTestRenderer } from "react-test-renderer";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
mock.module("expo-router", () => ({ Stack: { Screen: "header" } }));
mock.module("@/src/screens/VerseDetailContent", () => ({
  VerseDetailContent: "main",
}));

const { default: VerseDetailScreen } = await import("@/app/verse-detail");

test("verse detail leaves the stack title blank and keeps back navigation", () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(createElement(VerseDetailScreen));
  });
  const { options } = tree.root.findByType("header").props;
  expect(options.title).toBe("");
  expect(options.headerShown).not.toBe(false);
  expect(options.headerBackVisible).not.toBe(false);
  act(() => tree.unmount());
});
