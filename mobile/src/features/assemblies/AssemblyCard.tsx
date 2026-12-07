import type { ReactNode } from "react";
import {
  assemblyMembershipLabel,
  canRequestAssembly,
} from "@davar/shared/assembliesPresentation";
import type { Account, Assembly } from "@davar/shared/productContracts";
import { Action, Card, Copy } from "../product/ui";
import { useTranslation } from "@/src/i18n/useTranslation";

export function AssemblyCard({
  account,
  assembly,
  busy,
  onMeeting,
  onMembership,
  children,
}: {
  account: Account;
  assembly: Assembly;
  busy: boolean;
  onMeeting: (url: string) => void;
  onMembership: (action: "join" | "leave") => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const meetingUrl = assembly.meeting_url;
  return (
    <Card>
      <Copy>{assembly.name}</Copy>
      <Copy>
        {assembly.city || t("assemblies.kind.online")} ·{" "}
        {t(assemblyMembershipLabel(assembly.member_state))}
      </Copy>
      {meetingUrl ? (
        <Action
          label={t("assemblies.card.openMeeting")}
          disabled={busy}
          onPress={() => onMeeting(meetingUrl)}
        />
      ) : null}
      {canRequestAssembly(account, assembly) ? (
        <Action
          label={t("assemblies.card.join")}
          disabled={busy}
          onPress={() => onMembership("join")}
        />
      ) : null}
      {!assembly.can_manage && assembly.member_state !== "not_member" ? (
        <Action
          disabled={busy}
          label={t(
            assembly.member_state === "requested"
              ? "assemblies.card.cancelRequest"
              : "assemblies.card.leave",
          )}
          onPress={() => onMembership("leave")}
        />
      ) : null}
      {children}
    </Card>
  );
}
