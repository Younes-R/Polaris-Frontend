import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import "./globals.css";
import { getTheme } from "@/theme/theme-config";
import { PolarisStoreProvider } from "./polaris-store";
import { SiteHeader } from "./site-header";
import { AuthProvider } from "./auth-provider";
import { RoleGate } from "./role-gate";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata");
  return {
    title: t("title"),
    description: t("description"),
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable}`}
    >
      <body>
        <Suspense fallback={null}>
          <LocalizedApp>{children}</LocalizedApp>
        </Suspense>
      </body>
    </html>
  );
}

async function LocalizedApp({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const messages = await getMessages();
  const theme = await getTheme();

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <AuthProvider>
        <PolarisStoreProvider>
          <div className="app-root" data-theme={theme}>
            <SiteHeader theme={theme} />
            <main className="app-main">
              <RoleGate>{children}</RoleGate>
            </main>
          </div>
        </PolarisStoreProvider>
      </AuthProvider>
    </NextIntlClientProvider>
  );
}
