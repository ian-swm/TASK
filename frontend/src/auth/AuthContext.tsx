import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

import { apiGet, apiPost } from "../api/client";

export type User = {
  id: number;
  first_name: string;
  last_name: string;
  permission_level: "admin" | "tester" | "standard" | string;
};

type MeResponse = { user: User };
type LoginResponse = { user: User };
type RegisterResponse = { user: User };

type AuthContextValue = {
  booting: boolean;
  user: User | null;
  refreshMe: () => Promise<void>;
  login: (args: { person_id: number; pin: string }) => Promise<User>;
  register: (args: {
    first_name: string;
    last_name: string;
    pin: string;
    permission_level: "admin" | "tester" | "standard";
  }) => Promise<User>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider(props: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);

  async function refreshMe() {
    try {
      const r = await apiGet<MeResponse>("/api/auth/me");
      setUser(r.user);
    } catch (e: unknown) {
      const status = typeof e === "object" && e && "status" in e ? Number((e as any).status) : null;
      if (status === 401) {
        setUser(null);
        return;
      }
      throw e;
    }
  }

  useEffect(() => {
    refreshMe()
      .catch(() => {
        // Non-auth failures are shown in-page; boot must still complete.
        setUser(null);
      })
      .finally(() => setBooting(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    return {
      booting,
      user,
      refreshMe,
      async login(args) {
        const r = await apiPost<LoginResponse>("/api/auth/login", args);
        setUser(r.user);
        return r.user;
      },
      async register(args) {
        const r = await apiPost<RegisterResponse>("/api/auth/register", args);
        setUser(r.user);
        return r.user;
      },
      async logout() {
        try {
          await apiPost<{ ok: boolean }>("/api/auth/logout", {});
        } catch {
          // If the session is already invalid/expired, just clear local state.
        }
        setUser(null);
      },
    };
  }, [booting, user]);

  return <AuthContext.Provider value={value}>{props.children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}

