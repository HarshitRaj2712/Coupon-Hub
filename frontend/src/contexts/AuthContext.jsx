import React, { createContext, useCallback, useEffect, useState } from "react";
import api, {
  bumpSessionVersion,
  clearSession,
  getAccessToken,
  setAccessToken,
} from "../api/axios";

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext(null);

function readInitialToken() {
  const stored = getAccessToken() || localStorage.getItem("token");
  if (stored) {
    setAccessToken(stored);
  }
  return stored || null;
}

function readInitialUser() {
  try {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readInitialUser);
  const [token, setToken] = useState(readInitialToken);
  const loading = false;

  useEffect(() => {
    const handleSessionCleared = () => {
      setUser(null);
      setToken(null);
    };

    window.addEventListener("auth:session-cleared", handleSessionCleared);
    return () => {
      window.removeEventListener("auth:session-cleared", handleSessionCleared);
    };
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const res = await api.post(
      "/auth/login",
      { email, password },
      { withCredentials: true }
    );

    const { accessToken, user: userPayload } = res.data;

    bumpSessionVersion();
    setToken(accessToken);
    setUser(userPayload);
    setAccessToken(accessToken);
    localStorage.setItem("user", JSON.stringify(userPayload));
  }, []);

  const signup = useCallback(async ({ name, email, password }) => {
    const res = await api.post(
      "/auth/signup",
      { name, email, password },
      { withCredentials: true }
    );

    const { accessToken, user: userPayload } = res.data;

    bumpSessionVersion();
    setToken(accessToken);
    setUser(userPayload);
    setAccessToken(accessToken);
    localStorage.setItem("user", JSON.stringify(userPayload));
  }, []);

  const logout = useCallback(async () => {
    // Clear local session and bump version before the network call so an in-flight refresh cannot restore it
    setUser(null);
    setToken(null);
    clearSession({ notify: false });

    try {
      await api.post("/auth/logout", null, { withCredentials: true });
    } catch {
      // Ignore logout request errors after local session is cleared
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, signup, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}
