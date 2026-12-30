"use server";

import { cookies } from "next/headers";
import { isTheme, THEME_COOKIE_NAME, type Theme } from "./theme-config";

export async function setThemeAction(nextTheme: Theme) {
  if (!isTheme(nextTheme)) {
    throw new Error("Unsupported theme.");
  }

  const cookieStore = await cookies();
  cookieStore.set(THEME_COOKIE_NAME, nextTheme, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}
