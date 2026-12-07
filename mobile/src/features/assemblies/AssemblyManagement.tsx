import { Linking } from "react-native";
import type {
  Assembly,
  MembershipRequest,
} from "@davar/shared/productContracts";
import { genderLabel } from "@davar/shared/assembliesPresentation";
import { Action, Card, Copy, Field } from "../product/ui";
import { useTranslation } from "@/src/i18n/useTranslation";
export type ManagementTab = "qahal" | "people" | "requests";
export function AssemblyManagement({
  selected,
  members,
  tab,
  setTab,
  name,
  setName,
  meeting,
  setMeeting,
  busy,
  onSave,
  onDecide,
}: {
  selected: Assembly;
  members: MembershipRequest[];
  tab: ManagementTab;
  setTab: (value: ManagementTab) => void;
  name: string;
  setName: (value: string) => void;
  meeting: string;
  setMeeting: (value: string) => void;
  busy: boolean;
  onSave: (name: string, meeting: string) => void;
  onDecide: (id: string, decision: "accepted" | "declined") => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      {(["qahal", "people", "requests"] as const).map((item) => (
        <Action
          key={item}
          label={t(`assemblies.management.tabs.${item}`, {
            count: members.filter((m) => m.state === "requested").length,
          })}
          onPress={() => setTab(item)}
        />
      ))}
      {tab === "qahal" ? (
        <Card>
          <Field
            label={t("assemblies.management.name")}
            value={name}
            onChange={setName}
          />
          <Copy>{selected.city}</Copy>
          <Field
            label={t("assemblies.management.meetingHttps")}
            value={meeting}
            onChange={setMeeting}
          />
          <Action
            label={t("assemblies.management.saveAssembly")}
            disabled={busy || !name.trim()}
            onPress={() => onSave(name.trim(), meeting.trim())}
          />
        </Card>
      ) : (
        members
          .filter(
            (m) => m.state === (tab === "people" ? "member" : "requested"),
          )
          .map((member) => {
            const gender = genderLabel(member.user.gender);
            return (
              <Card key={member.id}>
                <Copy>{member.user.name}</Copy>
                {gender ? <Copy>{t(gender)}</Copy> : null}
                {member.user.age !== null && member.user.age !== undefined ? (
                  <Copy>
                    {t("assemblies.management.age", { age: member.user.age })}
                  </Copy>
                ) : null}
                {member.user.contact_url ? (
                  <Action
                    label={t("assemblies.discovery.contactTelegram")}
                    onPress={() =>
                      void Linking.openURL(member.user.contact_url!)
                    }
                  />
                ) : null}
                {member.state === "requested"
                  ? (["accepted", "declined"] as const).map((decision) => (
                      <Action
                        key={decision}
                        label={t(
                          decision === "accepted"
                            ? "assemblies.management.accept"
                            : "assemblies.management.decline",
                        )}
                        disabled={busy}
                        onPress={() => onDecide(member.id, decision)}
                      />
                    ))
                  : null}
              </Card>
            );
          })
      )}
    </>
  );
}
