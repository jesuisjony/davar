export type UpdateStatus =
  | "idle"
  | "checking"
  | "downloading"
  | "ready"
  | "upToDate"
  | "error";

type UpdateClient = {
  isEnabled: boolean;
  checkForUpdateAsync(): Promise<{
    isAvailable: boolean;
    isRollBackToEmbedded: boolean;
  }>;
  fetchUpdateAsync(): Promise<{
    isNew: boolean;
    isRollBackToEmbedded: boolean;
  }>;
  reloadAsync(): Promise<void>;
};

const automaticCheckInterval = 60_000;

function canCheck(status: UpdateStatus, manual: boolean, elapsed: number) {
  return (
    (status === "idle" || status === "upToDate" || status === "error") &&
    (manual || elapsed >= automaticCheckInterval)
  );
}

export function createUpdateService(
  client: UpdateClient,
  development: boolean,
  onStatus: (status: UpdateStatus) => void,
  now = Date.now,
) {
  const enabled = !development && client.isEnabled;
  let status: UpdateStatus = "idle";
  let lastCheck = -Infinity;
  const isReady = () => status === "ready";

  function publish(next: UpdateStatus) {
    status = next;
    onStatus(next);
  }

  async function check(manual: boolean) {
    const time = now();
    if (!enabled || !canCheck(status, manual, time - lastCheck)) return;
    lastCheck = time;
    publish("checking");
    try {
      const result = await client.checkForUpdateAsync();
      if (isReady()) return;
      if (!result.isAvailable && !result.isRollBackToEmbedded) {
        publish("upToDate");
        return;
      }
      publish("downloading");
      const fetched = await client.fetchUpdateAsync();
      if (!isReady()) {
        publish(
          fetched.isNew || fetched.isRollBackToEmbedded ? "ready" : "upToDate",
        );
      }
    } catch {
      if (!isReady()) publish("error");
    }
  }

  return {
    enabled,
    check: () => check(true),
    checkAutomatically: () => check(false),
    markPending() {
      if (enabled && !isReady()) publish("ready");
    },
    async restart() {
      if (!isReady()) return;
      try {
        await client.reloadAsync();
      } catch {
        publish("error");
      }
    },
  };
}
