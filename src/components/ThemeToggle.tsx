"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { setThemeAction } from "@/theme/theme-actions";
import type { Theme } from "@/theme/theme-config";

export function ThemeToggle({ initialTheme }: { initialTheme: Theme }) {
  const router = useRouter();
  const t = useTranslations("theme");
  const [isPending, startTransition] = useTransition();
  const [theme, setTheme] = useState<Theme>(initialTheme);

  function changeTheme(nextTheme: Theme) {
    if (theme === nextTheme || isPending) return;
    setTheme(nextTheme);
    const themedElement =
      document.querySelector<HTMLElement>(".app-root");
    if (themedElement) themedElement.dataset.theme = nextTheme;
    startTransition(async () => {
      await setThemeAction(nextTheme);
      router.refresh();
    });
  }

  return (
    <div className="language-toggle" role="group" aria-label={t("label")}>
      <button
        type="button"
        aria-pressed={theme === "light"}
        disabled={isPending}
        onClick={() => changeTheme("light")}
      >
        {t("light")}
      </button>
      <span aria-hidden="true">|</span>
      <button
        type="button"
        aria-pressed={theme === "dark"}
        disabled={isPending}
        onClick={() => changeTheme("dark")}
      >
        {t("dark")}
      </button>
    </div>
  );
}
