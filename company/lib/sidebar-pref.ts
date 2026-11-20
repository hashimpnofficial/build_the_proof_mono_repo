/**
 * Remembers whether the workspace side panel is open. Shared verbatim with company/lib/sidebar-pref.ts.
 * Storage can be missing or throw (private windows, blocked site data), so every access is guarded
 * and the sidebar always falls back to the closed rail.
 */
export type SidebarMode = "rail" | "open";
export const SIDEBAR_KEY = "btp.sidebar";

function defaultStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readSidebarMode(storage: Pick<Storage, "getItem"> | null = defaultStorage()): SidebarMode {
  try {
    return storage?.getItem(SIDEBAR_KEY) === "open" ? "open" : "rail";
  } catch {
    return "rail";
  }
}

export function writeSidebarMode(mode: SidebarMode, storage: Pick<Storage, "setItem"> | null = defaultStorage()): void {
  try {
    storage?.setItem(SIDEBAR_KEY, mode);
  } catch {
    /* Storage blocked: the choice simply isn't remembered. */
  }
}
