"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "./auth-provider";
import { usePolarisStore } from "./polaris-store";
import { LanguageToggle } from "@/components/LanguageToggle";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { Theme } from "@/theme/theme-config";

export function SiteHeader({ theme }: { theme: Theme }) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("nav");
  const tMenu = useTranslations("accountMenu");
  const { bundle } = usePolarisStore();
  const { role, status, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handlePointerDown(event: MouseEvent) {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  if (pathname === "/login") return null;

  const memberRole =
    role === "ADMIN" || role === "LAB_MEMBER" || role === "INTERN";

  return (
    <header className="site-header">
      <Link className="brand" href="/catalog" aria-label={t("brandLabel")}>
        <span className="brand-mark">P</span>
        <span>Polaris</span>
      </Link>
      <nav className="main-nav" aria-label={t("main")}>
        {memberRole && (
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
      {status === "authenticated" ? (
        <>
          {memberRole && (
            <button
              className="bundle-button"
              type="button"
              onClick={() => router.push("/catalog#bundle")}
            >
              {t("bundle")} <span className="count-badge">{bundle.length}</span>
            </button>
          )}
          <div className="account-menu" ref={menuRef} key={pathname}>
            <button
              className="account-menu-button"
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {tMenu("label")}
              <span className="chevron" aria-hidden="true">
                ▾
              </span>
            </button>
            {menuOpen && (
              <div className="account-menu-panel" role="menu">
                <Link
                  className="account-menu-item"
                  role="menuitem"
                  href="/profile"
                  onClick={() => setMenuOpen(false)}
                >
                  {tMenu("profile")}
                </Link>
                <div className="account-menu-section">
                  <span>{tMenu("language")}</span>
                  <LanguageToggle />
                </div>
                <div className="account-menu-section">
                  <span>{tMenu("theme")}</span>
                  <ThemeToggle initialTheme={theme} />
                </div>
                <div className="account-menu-divider" />
                <button
                  className="account-menu-item"
                  role="menuitem"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    signOut();
                    router.replace("/login");
                  }}
                >
                  {tMenu("signOut")}
                </button>
              </div>
            )}
          </div>
        </>
      ) : (
        <Link className="button secondary auth-header-button" href="/login">
          {t("signIn")}
        </Link>
      )}
    </header>
  );
}
