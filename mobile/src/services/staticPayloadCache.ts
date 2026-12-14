import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  emptyStaticPayloadStore,
  notePayloadVersion,
  parseStaticPayloadStore,
  readPayloadEntry,
  rememberPayloadEntry,
  type StaticPayloadStore,
} from "@davar/shared/staticPayloadStore";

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
): Promise<T | null> => readPayloadEntry<T>(await readStore(), cacheKey);

export const rememberStaticPayload = async (
  cacheKey: string,
  value: unknown,
): Promise<void> => {
  const next = rememberPayloadEntry(await readStore(), cacheKey, value);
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
