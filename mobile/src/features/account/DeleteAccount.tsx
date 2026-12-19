import { ProductApiError } from "@davar/shared/productClient";
import { useState } from "react";
import { ScrollView } from "react-native";
import { useTranslation } from "@/src/i18n/useTranslation";
import { PrimaryButton, QuietButton, SheetModal } from "../assemblies/v2Ui";
import { Copy } from "../product/ui";
import { useSession } from "./session";

export function DeleteAccount({ disabled = false }: { disabled?: boolean }) {
  const { t } = useTranslation();
  const deleteAccount = useSession((s) => s.deleteAccount);
  const [stage, setStage] = useState<
    "closed" | "confirm" | "pending" | "leader" | "failed"
  >("closed");
  const pending = stage === "pending";
  const label = t("settings.account.deleteAccount");

  function close() {
    if (!pending) setStage("closed");
  }

  async function confirm() {
    setStage("pending");
    try {
      await deleteAccount();
    } catch (error) {
      setStage(
        error instanceof ProductApiError && error.code === "assembly_leader"
          ? "leader"
          : "failed",
      );
    }
  }

  return (
    <>
      <QuietButton
        label={label}
        disabled={disabled}
        onPress={() => setStage("confirm")}
      />
      <SheetModal
        visible={stage !== "closed"}
        title={label}
        closeLabel={t("assemblies.v2.close")}
        onClose={close}
      >
        <ScrollView style={{ maxHeight: "50%" }}>
          <Copy>{t("settings.account.deleteConfirmation")}</Copy>
          {stage === "leader" ? (
            <Copy>{t("settings.account.deleteLeader")}</Copy>
          ) : null}
          {stage === "failed" ? (
            <Copy>{t("settings.account.deleteFailed")}</Copy>
          ) : null}
        </ScrollView>
        <PrimaryButton
          testID="delete-account-confirm"
          label={label}
          destructive
          disabled={disabled || pending || stage === "leader"}
          onPress={() => void confirm()}
        />
        <QuietButton
          centered
          label={t("settings.account.deleteCancel")}
          disabled={pending}
          onPress={close}
        />
      </SheetModal>
    </>
  );
}
