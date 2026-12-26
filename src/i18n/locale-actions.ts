"use server";

import { cookies } from "next/headers";
import { isLocale, LOCALE_COOKIE_NAME, type Locale } from "./config";

export async function setLocaleAction(nextLocale: Locale) {
  if (!isLocale(nextLocale)) {
    throw new Error("Unsupported locale.");
  }

  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE_NAME, nextLocale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}
