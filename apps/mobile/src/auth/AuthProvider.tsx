import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { request } from "@/api/request";
import type { Session } from "./session";
import { clearSession, loadSession, saveSession } from "./sessionStorage";

export type AuthMode = "sign-in" | "sign-up";

interface AuthValue {
  /** undefined while it's being read from the device, null when signed out. */
  session: Session | null | undefined;
  /** Throws the API's error if it's refused. */
  authenticate: (mode: AuthMode, username: string, password: string) => Promise<void>;
  signOut: () => void;
  /** Forgets a session the API no longer accepts. */
  dropSession: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    loadSession()
      .catch((error: unknown) => {
        console.warn("Couldn't read the saved sign-in.", error);
        return null;
      })
      .then(setSession);
  }, []);

  const dropSession = useCallback(() => {
    setSession(null);
    clearSession().catch((error: unknown) => console.warn("Couldn't clear the sign-in.", error));
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      session,
      dropSession,
      async authenticate(mode, username, password) {
        const created = await request<Session>(`/auth/${mode}`, {
          method: "POST",
          body: { username, password },
        });
        await saveSession(created);
        setSession(created);
      },
      signOut() {
        if (session) {
          // Signs out here even if the API can't be told; the token expires by itself.
          request("/auth/sign-out", { method: "POST", token: session.token }).catch(() => {});
        }

        dropSession();
      },
    }),
    [session, dropSession]
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthValue {
  const value = use(AuthContext);

  if (!value) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }

  return value;
}
