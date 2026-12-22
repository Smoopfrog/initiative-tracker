import type { Session } from "./session";

const KEY = "initiative-tracker.session";

/** Browsers have no secure storage for this, so any script on the page could read it. */
export async function loadSession(): Promise<Session | null> {
  const text = localStorage.getItem(KEY);
  return text ? (JSON.parse(text) as Session) : null;
}

export async function saveSession(session: Session) {
  localStorage.setItem(KEY, JSON.stringify(session));
}

export async function clearSession() {
  localStorage.removeItem(KEY);
}
