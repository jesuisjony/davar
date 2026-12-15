import { useEffect, useState } from "react";
import { useLocalSearchParams, router } from "expo-router";
import { ProductApiError } from "@davar/shared/productClient";
import { SignIn } from "@/src/features/account/SignIn";
import { completeSignIn, useSession } from "@/src/features/account/session";
import { Page, Copy } from "@/src/features/product/ui";
import { useTranslation } from "@/src/i18n/useTranslation";

export default function AuthCallback() {
  const { code, error } = useLocalSearchParams<{
    code?: string;
    error?: string;
  }>();
  return <SignInResult key={code} code={code} error={error} />;
}

function SignInResult({ code, error }: { code?: string; error?: string }) {
  const { t } = useTranslation();
  const account = useSession((state) => state.account);
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    if (!code) return;
    let active = true;
    void completeSignIn(code).then(
      () => {
        if (active) router.replace("/assemblies" as never);
      },
      (cause) => {
        if (active)
          setFailure(
            cause instanceof ProductApiError &&
              ["not_found", "expired_handoff", "invalid_handoff"].includes(
                cause.code,
              )
              ? "expired_or_used_link"
              : "unavailable",
          );
      },
    );
    return () => {
      active = false;
    };
  }, [code]);

  const reason = code ? failure : error || "unavailable";
  return (
    <Page title="Davar">
      {reason ? (
        <>
          <Copy>
            {reason === "expired_or_used_link"
              ? t("settings.account.expiredLink")
              : t("settings.account.unavailable")}
          </Copy>
          <SignIn link={!!account} />
        </>
      ) : (
        <Copy>{t("common.loading")}</Copy>
      )}
    </Page>
  );
}
