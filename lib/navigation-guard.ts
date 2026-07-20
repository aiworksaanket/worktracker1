/**
 * Optional in-page navigation guard (e.g. Tracker unsaved changes).
 * Returns true when navigation may proceed immediately; false when the page
 * handles confirmation and will navigate itself.
 */
export type NavigationGuard = (href: string) => boolean;

let guard: NavigationGuard | null = null;

export function setNavigationGuard(next: NavigationGuard | null) {
  guard = next;
}

/** Run the registered guard (if any). True = proceed with navigation. */
export function requestNavigation(href: string): boolean {
  if (!guard) return true;
  return guard(href);
}
