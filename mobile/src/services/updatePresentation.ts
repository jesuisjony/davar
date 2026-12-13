import type { UpdateStatus } from "./updates";

export function updatePresentation(status: UpdateStatus, dismissed = false) {
  const ready = status === "ready";
  const busy = status === "checking" || status === "downloading";
  return {
    showBanner: ready && !dismissed,
    action: ready ? "restart" : "check",
    busy,
    buttonKey:
      ready || busy ? `settings.updates.${status}` : "settings.updates.check",
    messageKey:
      status === "error" || status === "upToDate"
        ? `settings.updates.${status}`
        : null,
  } as const;
}
