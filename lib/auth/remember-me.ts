/** Browser preference: keep the user signed in after closing the browser. */
export const REMEMBER_ME_STORAGE_KEY = "worktracker_remember_me";

/** Saved email when Remember me is enabled. */
export const REMEMBER_EMAIL_STORAGE_KEY = "worktracker_remember_email";

/**
 * When set, auth cookies are written as session cookies (cleared when the
 * browser session ends). Read by the login client and session proxy.
 */
export const SESSION_ONLY_COOKIE = "worktracker_session_only";

export function getRememberMePreference(): boolean {
  if (typeof window === "undefined") return true;
  return localStorage.getItem(REMEMBER_ME_STORAGE_KEY) !== "false";
}

export function setRememberMePreference(remember: boolean): void {
  localStorage.setItem(REMEMBER_ME_STORAGE_KEY, remember ? "true" : "false");
  if (!remember) {
    localStorage.removeItem(REMEMBER_EMAIL_STORAGE_KEY);
  }
}

export function getRememberedEmail(): string {
  if (typeof window === "undefined") return "";
  if (localStorage.getItem(REMEMBER_ME_STORAGE_KEY) === "false") return "";
  return localStorage.getItem(REMEMBER_EMAIL_STORAGE_KEY) ?? "";
}

export function setRememberedEmail(email: string): void {
  if (localStorage.getItem(REMEMBER_ME_STORAGE_KEY) === "false") return;
  localStorage.setItem(REMEMBER_EMAIL_STORAGE_KEY, email.trim());
}

export function setSessionOnlyCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${SESSION_ONLY_COOKIE}=1; path=/; SameSite=Lax`;
}

export function clearSessionOnlyCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${SESSION_ONLY_COOKIE}=; path=/; Max-Age=0; SameSite=Lax`;
}

/** Strip persistent expiry so the browser treats auth cookies as session-only. */
export function asSessionCookieOptions<T extends { maxAge?: number; expires?: Date }>(
  options: T | undefined
): Omit<T, "maxAge" | "expires"> {
  if (!options) return {} as Omit<T, "maxAge" | "expires">;
  const { maxAge: _maxAge, expires: _expires, ...rest } = options;
  return rest;
}
