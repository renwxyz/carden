"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { AuthResponse, UserMeResponse } from "@/types/api";
import { apiRequest, tokenStorage } from "@/lib/api-client";

interface AuthContextValue {
  me: UserMeResponse | null;
  loading: boolean;
  refreshMe: () => Promise<UserMeResponse | null>;
  login: (email: string, password: string) => Promise<UserMeResponse | null>;
  register: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<UserMeResponse | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<UserMeResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async (): Promise<UserMeResponse | null> => {
    const token = tokenStorage.getAccessToken();
    if (!token) {
      setMe(null);
      setLoading(false);
      return null;
    }

    try {
      const { data } = await apiRequest<UserMeResponse>("/api/v1/users/me", {
        auth: true,
      });
      setMe(data);
      return data;
    } catch {
      tokenStorage.clear();
      setMe(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const token = tokenStorage.getAccessToken();

    (async () => {
      if (!token) {
        if (!cancelled) {
          setMe(null);
          setLoading(false);
        }
        return;
      }
      try {
        const { data } = await apiRequest<UserMeResponse>("/api/v1/users/me", {
          auth: true,
        });
        if (!cancelled) setMe(data);
      } catch {
        tokenStorage.clear();
        if (!cancelled) setMe(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const { data } = await apiRequest<AuthResponse>("/api/v1/auth/login", {
        method: "POST",
        body: { email, password },
      });
      tokenStorage.setTokens(data.access_token, data.refresh_token);
      return refreshMe();
    },
    [refreshMe]
  );

  const register = useCallback(
    async (fullName: string, email: string, password: string) => {
      const { data } = await apiRequest<AuthResponse>("/api/v1/auth/register", {
        method: "POST",
        body: { full_name: fullName, email, password },
      });
      tokenStorage.setTokens(data.access_token, data.refresh_token);
      return refreshMe();
    },
    [refreshMe]
  );

  const logout = useCallback(async () => {
    const refreshToken = tokenStorage.getRefreshToken();
    if (refreshToken) {
      await apiRequest("/api/v1/auth/logout", {
        method: "POST",
        body: { refresh_token: refreshToken },
      }).catch(() => {});
    }
    tokenStorage.clear();
    setMe(null);
  }, []);

  const value = useMemo(
    () => ({ me, loading, refreshMe, login, register, logout }),
    [me, loading, refreshMe, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
