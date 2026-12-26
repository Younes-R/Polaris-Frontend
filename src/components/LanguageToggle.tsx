"use client";

import { useEffect, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { setLocaleAction } from "@/i18n/locale-actions";
import type { Locale } from "@/i18n/config";

export function LanguageToggle() {
  const locale = useLocale();
  const router = useRouter();
  const t = useTranslations("language");
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  function changeLocale(nextLocale: Locale) {
    if (locale === nextLocale || isPending) return;
    startTransition(async () => {
      await setLocaleAction(nextLocale);
      router.refresh();
    });
  }

  return (
    <div className="language-toggle" role="group" aria-label={t("label")}>
      <button
        type="button"
        aria-pressed={locale === "en"}
        disabled={isPending}
        onClick={() => changeLocale("en")}
      >
        EN
      </button>
      <span aria-hidden="true">|</span>
      <button
        type="button"
        aria-pressed={locale === "fr"}
        disabled={isPending}
        onClick={() => changeLocale("fr")}
      >
        FR
      </button>
    </div>
  );
}
