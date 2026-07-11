import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api, setToken, getToken } from "./api";

type User = {
  id: string;
  email: string;
  name: string;
  role: "passenger" | "driver";
  phone?: string | null;
  emergency_contact?: string;
  wallet_balance?: number;
  rating?: number;
  online?: boolean;
  vehicle_make?: string | null;
  vehicle_plate?: string | null;
  vehicle_category?: string | null;
  current_lat?: number;
  current_lng?: number;
};

type Ctx = {
  user: User | null;
  loading: boolean;
  signIn: (token: string, user: User) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  setRole: (r: "passenger" | "driver") => Promise<void>;
};

const C = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const boot = useCallback(async () => {
    try {
      const t = await getToken();
      if (t) {
        const u = await api.me();
        setUser(u);
      }
    } catch {
      await setToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { boot(); }, [boot]);

  const signIn = async (token: string, u: User) => {
    await setToken(token);
    setUser(u);
  };
  const signOut = async () => {
    await setToken(null);
    setUser(null);
  };
  const refresh = async () => {
    const u = await api.me();
    setUser(u);
  };
  const setRole = async (r: "passenger" | "driver") => {
    const u = await api.updateMe({ role: r });
    setUser(u);
  };

  return (
    <C.Provider value={{ user, loading, signIn, signOut, refresh, setRole }}>
      {children}
    </C.Provider>
  );
}

export function useAuth() {
  const v = useContext(C);
  if (!v) throw new Error("useAuth must be inside AuthProvider");
  return v;
}
