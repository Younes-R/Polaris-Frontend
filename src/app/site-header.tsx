"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "./auth-provider";
import { usePolarisStore } from "./polaris-store";
import { LanguageToggle } from "@/components/LanguageToggle";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("nav");
  const { bundle } = usePolarisStore();
  const { role, status, signOut } = useAuth();

  if (pathname === "/login") return null;

  return (
    <header className="site-header">
      <Link className="brand" href="/catalog" aria-label={t("brandLabel")}>
        <span className="brand-mark">P</span>
        <span>Polaris</span>
      </Link>
      <nav className="main-nav" aria-label={t("main")}>
        {(role === "ADMIN" || role === "LAB_MEMBER" || role === "INTERN") && (
          <>
            <Link
              className={
                pathname === "/catalog" ? "nav-link active" : "nav-link"
              }
              href="/catalog"
            >
              {t("catalog")}
            </Link>
            <Link
              className={
                pathname === "/my-requests" ? "nav-link active" : "nav-link"
              }
              href="/my-requests"
            >
              {t("myRequests")}
            </Link>
          </>
        )}
        {role === "LAB_MEMBER" && (
          <Link
            className={
              pathname === "/requests" ? "nav-link active" : "nav-link"
            }
            href="/requests"
          >
            {t("requestQueue")}
          </Link>
        )}
        {role === "ADMIN" && (
          <>
            <Link
              className={
                pathname === "/requests" ? "nav-link active" : "nav-link"
              }
              href="/requests"
            >
              {t("requestQueue")}
            </Link>
            <Link
              className={
                pathname === "/inventory" ? "nav-link active" : "nav-link"
              }
              href="/inventory"
            >
              {t("inventory")}
            </Link>
            <Link
              className={
                pathname === "/acquisitions" ? "nav-link active" : "nav-link"
              }
              href="/acquisitions"
            >
              {t("acquisitions")}
            </Link>
            <Link
              className={pathname === "/users" ? "nav-link active" : "nav-link"}
              href="/users"
            >
              {t("accounts")}
            </Link>
          </>
        )}
      </nav>
      <LanguageToggle />
      {status === "authenticated" ? (
        <>
          {(role === "ADMIN" || role === "LAB_MEMBER" || role === "INTERN") && (
            <button
              className="bundle-button"
              type="button"
              onClick={() => router.push("/catalog#bundle")}
            >
              {t("bundle")} <span className="count-badge">{bundle.length}</span>
            </button>
          )}
          <button
            className="button secondary auth-header-button"
            type="button"
            onClick={() => {
              signOut();
              router.replace("/login");
            }}
          >
            {t("signOut")}
          </button>
        </>
      ) : (
        <Link className="button secondary auth-header-button" href="/login">
          {t("signIn")}
        </Link>
      )}
    </header>
  );
}
