import type { AuthUser, RegisterInput } from "@makershub/shared";
import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, SESSION_EXPIRED_EVENT } from "@/lib/http";
import { authAPI, type AuthSettings } from "./api";

export type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  settings: AuthSettings;
  login: (email: string, password: string) => Promise<AuthUser>;
  adminLogin: (username: string, password: string) => Promise<AuthUser>;
  register: (
    data: RegisterInput,
  ) => Promise<{ message: string; emailVerificationRequired: boolean; verificationEmailSent: boolean }>;
  logout: () => Promise<void>;
  logoutEverywhere: () => Promise<void>;
  // Replaces the cached user after a profile change.
  setUser: (user: AuthUser) => void;
  refreshUser: () => Promise<void>;
};

const DEFAULT_SETTINGS: AuthSettings = { emailVerificationRequired: false, emailEnabled: false };

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext<AuthContextValue | null>(null);

// Holds the logged-in user for the whole app. The session itself lives in an httpOnly cookie.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [settings, setSettings] = useState<AuthSettings>(DEFAULT_SETTINGS);

  const refreshUser = useCallback(async () => {
    try {
      setUser((await authAPI.me()).user);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status === 401) setUser(null);
    }
  }, []);

  useEffect(() => {
    Promise.all([
      refreshUser(),
      authAPI
        .settings()
        .then(setSettings)
        .catch(() => undefined),
    ]).finally(() => setIsLoading(false));
    const onExpired = () => setUser(null);
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [refreshUser]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: user !== null,
      settings,
      login: async (email, password) => {
        const { user: loggedIn } = await authAPI.login(email, password);
        setUser(loggedIn);
        return loggedIn;
      },
      adminLogin: async (username, password) => {
        const { user: loggedIn } = await authAPI.adminLogin(username, password);
        setUser(loggedIn);
        return loggedIn;
      },
      register: (data) => authAPI.register(data),
      logout: async () => {
        await authAPI.logout().catch(() => undefined);
        setUser(null);
      },
      logoutEverywhere: async () => {
        await authAPI.logoutAll();
        setUser(null);
      },
      setUser,
      refreshUser,
    }),
    [user, isLoading, settings, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
