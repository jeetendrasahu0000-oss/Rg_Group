import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import api from "../services/api";

const AuthContext = createContext(null);

const readStoredUser = () => {
  try {
    const raw = localStorage.getItem("rg_user");
    const token = localStorage.getItem("rg_token");
    if (!raw || !token) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(readStoredUser);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem("rg_token")));

  const syncFromStorage = useCallback(() => {
    setUser(readStoredUser());
  }, []);

  const persistAuth = useCallback(({ token, accessToken, refreshToken, user: userData }) => {
    const finalAccess = accessToken || token;
    if (finalAccess) localStorage.setItem("rg_token", finalAccess);
    if (refreshToken) localStorage.setItem("rg_refresh_token", refreshToken);
    if (userData) localStorage.setItem("rg_user", JSON.stringify(userData));
    setUser(userData || readStoredUser());
    window.dispatchEvent(new Event("rg-auth-change"));
  }, []);

  const clearAuth = useCallback(() => {
    localStorage.removeItem("rg_token");
    localStorage.removeItem("rg_refresh_token");
    localStorage.removeItem("rg_user");
    setUser(null);
    window.dispatchEvent(new Event("rg-auth-change"));
  }, []);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem("rg_token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }

    try {
      const { data } = await api.get("/api/auth/me");
      if (data?.success && data?.user) {
        localStorage.setItem("rg_user", JSON.stringify(data.user));
        setUser(data.user);
        window.dispatchEvent(new Event("rg-auth-change"));
        return data.user;
      }
      return null;
    } catch {
      clearAuth();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearAuth]);

  const logout = useCallback(async () => {
    try {
      const refreshToken = localStorage.getItem("rg_refresh_token");
      await api.post("/api/auth/logout", refreshToken ? { refreshToken } : {});
    } catch {
      // Clear local session regardless of network error
    } finally {
      clearAuth();
    }
  }, [clearAuth]);

  const logoutAll = useCallback(async () => {
    try {
      await api.post("/api/auth/logout-all");
    } finally {
      clearAuth();
    }
  }, [clearAuth]);

  useEffect(() => {
    refreshUser();
    window.addEventListener("rg-auth-change", syncFromStorage);
    window.addEventListener("storage", syncFromStorage);
    return () => {
      window.removeEventListener("rg-auth-change", syncFromStorage);
      window.removeEventListener("storage", syncFromStorage);
    };
  }, [refreshUser, syncFromStorage]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user && localStorage.getItem("rg_token")),
        persistAuth,
        refreshUser,
        logout,
        logoutAll,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
};
