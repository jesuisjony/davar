import { afterEach, expect, mock, test } from "bun:test";

(globalThis as { __DEV__?: boolean }).__DEV__ = true;
mock.module("react-native", () => ({
  NativeModules: {
    SourceCode: {
      scriptURL: "http://127.0.0.1:8081/index.bundle?platform=ios",
    },
  },
  Platform: { OS: "ios" },
}));

const { fetchTs2009ChapterStatic, resetTs2009ChapterCacheForTests } =
  await import("./scriptureTs2009");
const { rememberStaticPayload } = await import("./staticPayloadCache");
const {
  resetStaticDataRequestCachesForTests,
  staticDataRequest,
  tthChapterRequest,
} = await import("./api");

let originalFetch: typeof fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  resetTs2009ChapterCacheForTests();
  resetStaticDataRequestCachesForTests();
});

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const recordUrls = (bodyFor: (url: string) => Response) => {
  originalFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    urls.push(url);
    return bodyFor(url);
  }) as unknown as typeof fetch;
  return urls;
};

test("requests the English chapter before the whole book", async () => {
  const urls = recordUrls((url) =>
    url.includes("/api/ts2009/bereshit/1.json")
      ? jsonResponse({ chapter: 1, verses: { "1": "In the beginning" } })
      : jsonResponse({ error: url }, 404),
  );

  const verses = await fetchTs2009ChapterStatic("genesis", 1);
  expect(verses?.get(1)).toBe("In the beginning");
  expect(urls.some((url) => url.includes("/api/ts2009/bereshit/1.json"))).toBe(
    true,
  );
  expect(urls.some((url) => url.endsWith("/bereshit.json"))).toBe(false);
});

test("requests one Spanish chapter before the whole book", async () => {
  const seen: string[] = [];
  originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    seen.push(url);
    if (!url.includes("/api/tth-chapter/bereshit/1.json")) {
      return jsonResponse({ error: url }, 404);
    }
    return jsonResponse({
      chapter: 1,
      verses: [{ verse: 1, tth: "En el principio" }],
    });
  }) as unknown as typeof fetch;

  const chapter = await tthChapterRequest<{
    verses: Array<{ tth: string }>;
  }>("bereshit", 1);
  expect(chapter.verses[0]?.tth).toBe("En el principio");
  expect(
    seen.some((url) => url.includes("/api/tth-chapter/bereshit/1.json")),
  ).toBe(true);
  expect(seen.some((url) => url.includes("/data/tth/bereshit.json"))).toBe(
    false,
  );
});

test("serves a repeated chapter from the persisted payload", async () => {
  originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    return jsonResponse([{ chapter: 1, verse: 1, hebrew: "ב" }]);
  }) as unknown as typeof fetch;

  await rememberStaticPayload("oe/genesis/1.json", [
    { chapter: 1, verse: 1, hebrew: "ב" },
  ]);
  const repeated =
    await staticDataRequest<Array<{ hebrew: string }>>("oe/genesis/1.json");
  expect(repeated[0]?.hebrew).toBe("ב");
  expect(calls).toBe(0);
});
