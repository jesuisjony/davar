import * as Updates from "expo-updates";
import React, { createContext, useContext, useEffect, useState } from "react";
import { useTranslation } from "@/src/i18n/useTranslation";
import { Alert, AppState } from "react-native";
import { createUpdateService, type UpdateStatus } from "@/src/services/updates";

const metadata = {
  runtimeVersion: Updates.runtimeVersion,
  channel: Updates.channel,
  updateId: Updates.updateId?.slice(0, 8) ?? null,
  fullUpdateId: Updates.updateId,
  isEmbeddedLaunch: Updates.isEmbeddedLaunch,
};

type UpdatesValue = typeof metadata & {
  status: UpdateStatus;
  enabled: boolean;
  check: () => Promise<void>;
  restart: () => Promise<void>;
};

const UpdatesContext = createContext<UpdatesValue | null>(null);

export function UpdatesProvider({ children }: React.PropsWithChildren) {
  const [status, setStatus] = useState<UpdateStatus>("idle");
  const [service] = useState(() =>
    createUpdateService(Updates, __DEV__, setStatus),
  );
  const { isUpdatePending } = Updates.useUpdates();

  useEffect(() => {
    if (isUpdatePending) service.markPending();
  }, [isUpdatePending, service]);

  useEffect(() => {
    if (!service.enabled) return;
    void service.checkAutomatically();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void service.checkAutomatically();
    });
    return () => subscription.remove();
  }, [service]);

  const { enabled, check } = service;
  const { t } = useTranslation();
  async function restart() {
    try {
      await service.restart();
    } catch {
      Alert.alert(t("settings.updates.title"), t("settings.updates.error"));
    }
  }

  return (
    <UpdatesContext.Provider
      value={{ ...metadata, status, enabled, check, restart }}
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
