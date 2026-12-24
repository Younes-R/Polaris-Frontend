import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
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

export const metadata: Metadata = {
  title: "Polaris Lab Inventory",
  description: "Browse lab resources and manage assignment requests",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        <AuthProvider>
          <PolarisStoreProvider>
            <SiteHeader />
            <main className="app-main">
              <RoleGate>{children}</RoleGate>
            </main>
          </PolarisStoreProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
