import { cookies } from "next/headers";

export const themes = ["light", "dark"] as const;
export type Theme = (typeof themes)[number];
export const defaultTheme: Theme = "light";
export const THEME_COOKIE_NAME = "polaris_theme";

export function isTheme(value: string | undefined): value is Theme {
  return themes.some((theme) => theme === value);
}

export async function getTheme(): Promise<Theme> {
  const cookieStore = await cookies();
  const rawTheme = cookieStore.get(THEME_COOKIE_NAME)?.value;
  return isTheme(rawTheme) ? rawTheme : defaultTheme;
}
