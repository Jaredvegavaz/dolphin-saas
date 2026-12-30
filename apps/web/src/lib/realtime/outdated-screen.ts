import { reportActionFailure } from "@/lib/action-failure";

const RELOADED_AT_KEY = "dolphin_outdated_reload";
/** Reloading again this soon would mean that reloading does not help. */
const RELOAD_AGAIN_MS = 10 * 60_000;

/** Dolphin was updated while this screen was open, so the server no longer answers it. */
export function handleOutdatedScreen(error: unknown, reload: boolean): void {
  if (reload && claimReload()) {
    window.location.reload();
    return;
  }
  reportActionFailure(error);
}

function claimReload(): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(RELOADED_AT_KEY) ?? 0);
    if (Date.now() - last < RELOAD_AGAIN_MS) return false;
    window.sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()));
    return true;
  } catch {
    // Without storage there is no way to stop a loop, so the person decides.
    return false;
  }
}
