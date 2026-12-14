export type UpdateStatus =
  | "idle"
  | "checking"
  | "available"
  | "downloading"
  | "ready"
  | "upToDate"
  | "error";

export type UpdateSnapshot = {
  status: UpdateStatus;
  updateId: string | null;
};

type UpdateCheck = {
  isAvailable: boolean;
  isRollBackToEmbedded: boolean;
  manifest?: { id?: string };
};

type UpdateClient = {
  isEnabled: boolean;
  checkForUpdateAsync(): Promise<UpdateCheck>;
  fetchUpdateAsync(): Promise<{
    isNew: boolean;
    isRollBackToEmbedded: boolean;
  }>;
  reloadAsync(): Promise<void>;
};

const automaticCheckInterval = 60_000;
const ROLLBACK_ID = "embedded-rollback";

export function offeredUpdateId(result: UpdateCheck): string | null {
  if (result.isRollBackToEmbedded) return ROLLBACK_ID;
  if (!result.isAvailable) return null;
  const id = result.manifest?.id?.trim();
  return id ? id : null;
}

function canCheck(status: UpdateStatus, manual: boolean, elapsed: number) {
  return (
    (status === "idle" || status === "upToDate" || status === "error") &&
    (manual || elapsed >= automaticCheckInterval)
  );
}

function holdsOffer(status: UpdateStatus) {
  return (
    status === "available" || status === "downloading" || status === "ready"
  );
}

export function createUpdateService(
  client: UpdateClient,
  development: boolean,
  onStatus: (snapshot: UpdateSnapshot) => void,
  now = Date.now,
) {
  const enabled = !development && client.isEnabled;
  let snapshot: UpdateSnapshot = { status: "idle", updateId: null };
  let lastCheck = -Infinity;

  function publish(status: UpdateStatus, updateId: string | null = null) {
    snapshot = { status, updateId };
    onStatus(snapshot);
  }

  async function check(manual: boolean, online = true) {
    const time = now();
    if (
      !enabled ||
      !online ||
      !canCheck(snapshot.status, manual, time - lastCheck)
    )
      return;
    lastCheck = time;
    publish("checking");
    try {
      const result = await client.checkForUpdateAsync();
      if (holdsOffer(snapshot.status)) return;
      const updateId = offeredUpdateId(result);
      publish(updateId ? "available" : "upToDate", updateId);
    } catch {
      if (!holdsOffer(snapshot.status)) publish("error");
    }
  }

  return {
    enabled,
    check: (online = true) => check(true, online),
    checkAutomatically: (online = true) => check(false, online),
    markPending(updateId: string | null = "pending") {
      if (
        !enabled ||
        snapshot.status === "ready" ||
        snapshot.status === "downloading"
      )
        return;
      publish("ready", updateId ?? "pending");
    },
    dismiss() {
      if (snapshot.status === "available" || snapshot.status === "ready")
        publish("idle");
    },
    async apply() {
      if (!enabled) return;
      if (snapshot.status !== "available" && snapshot.status !== "ready")
        return;
      const updateId = snapshot.updateId;
      if (snapshot.status === "available") {
        publish("downloading", updateId);
        try {
          const fetched = await client.fetchUpdateAsync();
          if (!fetched.isNew && !fetched.isRollBackToEmbedded) {
            publish("upToDate");
            return;
          }
        } catch {
          publish("available", updateId);
          return;
        }
      }
      publish("ready", updateId);
      try {
        await client.reloadAsync();
      } catch (error) {
        publish("ready", updateId);
        throw error;
      }
    },
    async restart() {
      if (!enabled || snapshot.status !== "ready") return;
      await client.reloadAsync();
    },
  };
}
