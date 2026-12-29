import { expect, mock, test } from "bun:test";
import { interlinearGlossesPath } from "@davar/shared/staticDataPaths";
import { STATIC_PAYLOAD_CHARS } from "@davar/shared/staticPayloadStore";

const disk = new Map<string, string>();
mock.module("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => disk.get(key) ?? null,
    setItem: async (key: string, value: string) => disk.set(key, value),
  },
}));

const { rememberStaticPayload, recallStaticPayload, noteStaticDataVersion } =
  await import("./staticPayloadCache");

test("offline glosses can exceed the chapter limit and expire with the static data", async () => {
  const path = interlinearGlossesPath();
  const glosses = {
    H7225: { en: "beginning".repeat(STATIC_PAYLOAD_CHARS / 8) },
  };
  await noteStaticDataVersion("first");
  await rememberStaticPayload(path, glosses);
  expect(await recallStaticPayload<typeof glosses>(path)).toEqual(glosses);
  await noteStaticDataVersion("next");
  expect(await recallStaticPayload<typeof glosses>(path)).toBeNull();
});
