import * as Updates from "expo-updates";
import React, { createContext, useContext, useEffect, useState } from "react";
import { Alert, AppState, Platform } from "react-native";
import { useTranslation } from "@/src/i18n/useTranslation";
import {
  loadSkippedUpdateIds,
  saveSkippedUpdateIds,
} from "@/src/services/storage";
import { rememberSkippedUpdate } from "@/src/services/updatePresentation";
import {
  createUpdateService,
  type UpdateSnapshot,
  type UpdateStatus,
} from "@/src/services/updates";
import { useAppStore } from "@/src/store/useAppStore";

const metadata = {
  runtimeVersion: Updates.runtimeVersion,
  channel: Updates.channel,
  updateId: Updates.updateId?.slice(0, 8) ?? null,
  fullUpdateId: Updates.updateId,
  isEmbeddedLaunch: Updates.isEmbeddedLaunch,
};

type UpdatesValue = typeof metadata & {
  status: UpdateStatus;
  offeredUpdateId: string | null;
  updateId: string | null;
  enabled: boolean;
  skipsReady: boolean;
  skippedIds: readonly string[];
  check: () => Promise<void>;
  apply: () => Promise<void>;
  restart: () => Promise<void>;
  skip: () => void;
};

const UpdatesContext = createContext<UpdatesValue | null>(null);

function pendingUpdateId(info: Updates.UpdateInfo | undefined) {
  if (!info) return "pending";
  if (info.type === Updates.UpdateInfoType.ROLLBACK) return "embedded-rollback";
  return info.updateId;
}

export function UpdatesProvider({ children }: React.PropsWithChildren) {
  const [snapshot, setSnapshot] = useState<UpdateSnapshot>({
    status: "idle",
    updateId: null,
  });
  const [skippedIds, setSkippedIds] = useState<readonly string[]>([]);
  const [skipsReady, setSkipsReady] = useState(false);
  const [service] = useState(() =>
    createUpdateService(Updates, __DEV__ || Platform.OS === "web", setSnapshot),
  );
  const live = Updates.useUpdates();
  const isConnected = useAppStore((state) => state.isConnected);

  useEffect(() => {
    let cancel = false;
    void loadSkippedUpdateIds()
      .then((ids) => {
        if (!cancel) setSkippedIds(ids);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancel) setSkipsReady(true);
      });
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!service.enabled || !live.isUpdatePending) return;
    service.markPending(pendingUpdateId(live.downloadedUpdate));
  }, [live.downloadedUpdate, live.isUpdatePending, service]);

  useEffect(() => {
    if (!service.enabled || !skipsReady) return;
    void service.checkAutomatically(isConnected);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void service.checkAutomatically(isConnected);
    });
    return () => subscription.remove();
  }, [isConnected, service, skipsReady]);

  const { t } = useTranslation();
  const { enabled } = service;

  async function apply() {
    try {
      await service.apply();
    } catch {
      // The prompt stays up so Update can be tried again. Settings reports its own restart.
    }
  }

  async function restart() {
    try {
      await service.restart();
    } catch {
      Alert.alert(t("settings.updates.title"), t("settings.updates.error"));
    }
  }

  function skip() {
    const id = snapshot.updateId;
    if (!id) return;
    const next = rememberSkippedUpdate(skippedIds, id);
    setSkippedIds(next);
    service.dismiss();
    void saveSkippedUpdateIds(next);
  }

  function check() {
    return service.check(useAppStore.getState().isConnected);
  }

  return (
    <UpdatesContext.Provider
      value={{
        ...metadata,
        status: snapshot.status,
        offeredUpdateId: snapshot.updateId,
        updateId: metadata.updateId,
        enabled,
        skipsReady,
        skippedIds,
        check,
        apply,
        restart,
        skip,
      }}
    >
      {children}
    </UpdatesContext.Provider>
  );
}

export function useUpdates() {
  const updates = useContext(UpdatesContext);
  if (!updates) throw new Error("useUpdates requires UpdatesProvider");
  return updates;
}
