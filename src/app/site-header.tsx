"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "./auth-provider";
import { usePolarisStore } from "./polaris-store";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { bundle } = usePolarisStore();
  const { role, status, signOut } = useAuth();

  if (pathname === "/login") return null;

  return (
    <header className="site-header">
      <Link className="brand" href="/catalog" aria-label="Polaris catalog">
        <span className="brand-mark">P</span>
        <span>Polaris</span>
      </Link>
      <nav className="main-nav" aria-label="Main navigation">
        {(role === "ADMIN" || role === "LAB_MEMBER") && (
          <>
            <Link
              className={
                pathname === "/catalog" ? "nav-link active" : "nav-link"
              }
              href="/catalog"
            >
              Catalog
            </Link>
            <Link
              className={
                pathname === "/my-requests" ? "nav-link active" : "nav-link"
              }
              href="/my-requests"
            >
              My requests
            </Link>
          </>
        )}
        {role === "ADMIN" && (
          <>
            <Link
              className={
                pathname === "/requests" ? "nav-link active" : "nav-link"
              }
              href="/requests"
            >
              Request queue
            </Link>
            <Link
              className={
                pathname === "/inventory" ? "nav-link active" : "nav-link"
              }
              href="/inventory"
            >
              Inventory
            </Link>
            <Link
              className={
                pathname === "/acquisitions" ? "nav-link active" : "nav-link"
              }
              href="/acquisitions"
            >
              Acquisitions
            </Link>
          </>
        )}
      </nav>
      {status === "authenticated" ? (
        <>
          {(role === "ADMIN" || role === "LAB_MEMBER") && (
            <button
              className="bundle-button"
              type="button"
              onClick={() => router.push("/catalog#bundle")}
            >
              Bundle <span className="count-badge">{bundle.length}</span>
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
            Sign out
          </button>
        </>
      ) : (
        <Link className="button secondary auth-header-button" href="/login">
          Sign in
        </Link>
      )}
    </header>
  );
}
