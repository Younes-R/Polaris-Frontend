"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, type ReactNode } from "react";
import { useAuth, type AuthRole } from "./auth-provider";

const adminRoles: AuthRole[] = ["ADMIN"];
const memberRoles: AuthRole[] = ["ADMIN", "LAB_MEMBER", "INTERN"];
const reviewRoles: AuthRole[] = ["ADMIN", "LAB_MEMBER"];
const allRoles: AuthRole[] = [
  "ADMIN",
  "LAB_MEMBER",
  "WAITING_ASSIGNMENT",
  "INTERN",
];
const noRoles: AuthRole[] = [];

function allowedRoles(pathname: string): AuthRole[] | null {
  if (
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/auth/callback" ||
    pathname === "/"
  ) {
    return null;
  }
  if (pathname === "/requests" || pathname.startsWith("/requests/")) {
    return reviewRoles;
  }
  if (pathname === "/users" || pathname.startsWith("/users/")) {
    return adminRoles;
  }
  if (
    pathname === "/inventory" ||
    pathname.startsWith("/inventory/") ||
    pathname === "/acquisitions" ||
    pathname.startsWith("/acquisitions/")
  ) {
    return adminRoles;
  }
  if (
    pathname === "/catalog" ||
    pathname.startsWith("/catalog/") ||
    pathname === "/my-requests" ||
    pathname.startsWith("/my-requests/")
  ) {
    return memberRoles;
  }
  if (pathname === "/profile") {
    return allRoles;
  }
  return noRoles;
}

export function RoleGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("roleGate");
  const { role, status, error, reloadProfile, signOut } = useAuth();
  const roles = allowedRoles(pathname);

  useEffect(() => {
    if (roles && status === "unauthenticated") {
      router.replace(`/login?returnTo=${encodeURIComponent(pathname)}`);
    }
  }, [pathname, roles, router, status]);

  if (!roles) return children;
  const checking = status === "loading";
  const redirecting = status === "unauthenticated";
  const failed = status === "error";
  const denied =
    status === "authenticated" && (!role || !roles.includes(role));
  const waitingAssignment =
    status === "authenticated" &&
    role === "WAITING_ASSIGNMENT" &&
    pathname !== "/profile";
  const blocked = checking || redirecting || failed || denied || waitingAssignment;

  return (
    <div className="role-gate">
      <div
        className="role-gate-content"
        aria-hidden={blocked}
        inert={blocked}
      >
        {children}
      </div>
      {blocked && (
        <div
          className="role-gate-overlay"
          role={failed || denied ? "alert" : "status"}
        >
          {checking && <p>{t("checkingSession")}</p>}
          {redirecting && <p>{t("redirecting")}</p>}
          {waitingAssignment && (
            <>
              <h1>{t("waitingAssignmentTitle")}</h1>
              <p>{t("waitingAssignmentDescription")}</p>
              <button
                className="button secondary"
                type="button"
                onClick={() => {
                  signOut();
                  router.replace("/login");
                }}
              >
                {t("signOut")}
              </button>
            </>
          )}
          {failed && (
            <>
              <h1>{t("verificationFailed")}</h1>
              <p>{error}</p>
              <button
                className="button secondary"
                type="button"
                onClick={() => void reloadProfile()}
              >
                {t("retry")}
              </button>
            </>
          )}
          {denied && !waitingAssignment && (
            <>
              <h1>{t("accessDenied")}</h1>
              <p>{t("noPermission")}</p>
              <Link className="button secondary" href="/catalog">
                {t("catalog")}
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}
