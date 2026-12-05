import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { authRequest, refreshSession } from "./api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const acceptSession = useCallback((data) => {
    setSession({ accessToken: data.accessToken, user: data.user });
    setError("");
  }, []);

  useEffect(() => {
    let active = true;
    refreshSession()
      .then((data) => {
        if (active) acceptSession(data);
      })
      .catch((requestError) => {
        if (active && requestError.status !== 401) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [acceptSession]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (!session?.user.preferences?.theme) {
      delete document.documentElement.dataset.theme;
      return undefined;
    }
    const preference = session.user.preferences.theme;
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const updateTheme = () => {
      document.documentElement.dataset.theme =
        preference === "system" ? (media?.matches ? "dark" : "light") : preference;
    };
    updateTheme();
    if (preference !== "system" || !media) return undefined;
    media.addEventListener?.("change", updateTheme);
    return () => media.removeEventListener?.("change", updateTheme);
  }, [session?.user.preferences?.theme]);

  const login = useCallback(
    async (credentials) => acceptSession(await authRequest("login", credentials)),
    [acceptSession],
  );
  const signup = useCallback(
    async (credentials) => acceptSession(await authRequest("signup", credentials)),
    [acceptSession],
  );
  const logout = useCallback(async () => {
    await authRequest("logout");
    setSession(null);
  }, []);
  const updatePreferences = useCallback((preferences) => {
    setSession((current) =>
      current
        ? {
            ...current,
            user: {
              ...current.user,
              preferences: { ...current.user.preferences, ...preferences },
            },
          }
        : current,
    );
  }, []);

  const value = useMemo(
    () => ({ session, loading, error, login, signup, logout, updatePreferences }),
    [session, loading, error, login, signup, logout, updatePreferences],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}
