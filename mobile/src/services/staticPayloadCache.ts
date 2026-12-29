import { interlinearGlossesPath } from "@davar/shared/staticDataPaths";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  emptyStaticPayloadStore,
  notePayloadVersion,
  parseStaticPayloadStore,
  readPayloadEntry,
  rememberPayloadEntry,
  type StaticPayloadStore,
} from "@davar/shared/staticPayloadStore";

const GLOSSES_KEY = "davar.interlinear.v1";
const STORAGE_KEY = "davar.staticPayloads.v1";

let memoryStore: StaticPayloadStore | null = null;
let loadStore: Promise<StaticPayloadStore> | null = null;

const readStore = async (): Promise<StaticPayloadStore> => {
  if (memoryStore) return memoryStore;
  if (!loadStore) {
    loadStore = (async () => {
      try {
        return parseStaticPayloadStore(await AsyncStorage.getItem(STORAGE_KEY));
      } catch {
        return emptyStaticPayloadStore();
      }
    })();
  }
  memoryStore = await loadStore;
  return memoryStore;
};

const writeStore = (store: StaticPayloadStore): void => {
  memoryStore = store;
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(store)).catch(
    () => undefined,
  );
};

export const recallStaticPayload = async <T>(
  cacheKey: string,
): Promise<T | null> => {
  const store = await readStore();
  if (cacheKey !== interlinearGlossesPath())
    return readPayloadEntry<T>(store, cacheKey);
  try {
    const raw = await AsyncStorage.getItem(GLOSSES_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw);
    return cached.version === store.version ? cached.glosses : null;
  } catch {
    return null;
  }
};

export const rememberStaticPayload = async (
  cacheKey: string,
  value: unknown,
): Promise<void> => {
  const store = await readStore();
  if (cacheKey === interlinearGlossesPath()) {
    await AsyncStorage.setItem(
      GLOSSES_KEY,
      JSON.stringify({ version: store.version, glosses: value }),
    ).catch(() => undefined);
    return;
  }
  const next = rememberPayloadEntry(store, cacheKey, value);
  if (next) writeStore(next);
};

export const noteStaticDataVersion = async (
  version: string | null,
): Promise<void> => {
  const next = notePayloadVersion(await readStore(), version);
  if (next) writeStore(next);
};

export const resetStaticPayloadCacheForTests = (): void => {
  memoryStore = emptyStaticPayloadStore();
  loadStore = Promise.resolve(memoryStore);
};
