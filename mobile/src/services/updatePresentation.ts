import type { UpdateStatus } from "./updates";

export function updatePresentation(status: UpdateStatus) {
  const busy = status === "checking" || status === "downloading";
  return {
    action:
      status === "ready"
        ? "restart"
        : status === "available"
          ? "apply"
          : "check",
    busy,
    buttonKey:
      status === "available"
        ? "settings.updates.prompt.update"
        : status === "ready" || busy
          ? `settings.updates.${status}`
          : "settings.updates.check",
    messageKey:
      status === "error" || status === "upToDate"
        ? `settings.updates.${status}`
        : null,
  } as const;
}

export function shouldShowUpdatePrompt({
  enabled,
  online,
  status,
  updateId,
  skippedIds,
}: {
  enabled: boolean;
  online: boolean;
  status: UpdateStatus;
  updateId: string | null;
  skippedIds: readonly string[];
}) {
  if (!enabled || !online || !updateId || skippedIds.includes(updateId))
    return false;
  return (
    status === "available" || status === "downloading" || status === "ready"
  );
}

export function rememberSkippedUpdate(
  skipped: readonly string[],
  updateId: string,
) {
  return skipped.includes(updateId) ? [...skipped] : [...skipped, updateId];
}

type UpdateMetadata = {
  runtimeVersion: string | null;
  channel: string | null;
  updateId: string | null;
  isEmbeddedLaunch: boolean;
};

export function formatUpdateMetadata(
  updates: UpdateMetadata,
  {
    appVersion,
    runtimeLabel,
    embeddedLabel,
    isRTL,
  }: {
    appVersion: string;
    runtimeLabel: string;
    embeddedLabel: string;
    isRTL: boolean;
  },
) {
  const metadataValue = (value: string | null) =>
    isRTL ? `\u2066${value ?? "—"}\u2069` : (value ?? "—");
  const runtime = metadataValue(updates.runtimeVersion);
  const channel = metadataValue(updates.channel);
  const build =
    updates.isEmbeddedLaunch || !updates.updateId
      ? embeddedLabel
      : metadataValue(updates.updateId);
  const app = metadataValue(`Davar ${appVersion}`);
  return {
    metadata: { runtime, channel, build },
    footer: `${app} · ${runtimeLabel} ${runtime} · ${channel} · ${build}`,
  };
}
