const ACCESS_TOKEN_KEY = "polaris-access-token";
let unauthorizedHandler: ((returnTo: string) => void) | null = null;

export function getAccessToken() {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(ACCESS_TOKEN_KEY);
}

export function setAccessToken(token: string) {
  window.sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
}

export function clearAccessToken() {
  if (typeof window !== "undefined") {
    window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  }
}

export function setUnauthorizedHandler(
  handler: ((returnTo: string) => void) | null,
) {
  unauthorizedHandler = handler;
}

export function handleUnauthorizedSession() {
  clearAccessToken();
  if (
    typeof window === "undefined" ||
    window.location.pathname === "/login" ||
    window.location.pathname === "/auth/callback" ||
    !unauthorizedHandler
  ) {
    return;
  }

  const returnTo = `${window.location.pathname}${window.location.search}`;
  unauthorizedHandler(returnTo);
}
