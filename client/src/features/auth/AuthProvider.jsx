import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { authRequest } from "./api.js";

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
    authRequest("refresh")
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

  const value = useMemo(
    () => ({ session, loading, error, login, signup, logout }),
    [session, loading, error, login, signup, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}
