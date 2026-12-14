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
