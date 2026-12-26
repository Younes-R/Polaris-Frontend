"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

const errorMessageKeys: Record<string, string> = {
  access_denied: "accessDenied",
  missing_code: "missingCode",
  google_auth_failed: "googleAuthFailed",
};

export default function LoginErrorBanner() {
  const reason = useSearchParams().get("error");
  const t = useTranslations("authErrors");
  if (!reason) return null;

  return (
    <p className="auth-notice auth-notice-error" role="status">
      {t(errorMessageKeys[reason] ?? "unknown")}
    </p>
  );
}
