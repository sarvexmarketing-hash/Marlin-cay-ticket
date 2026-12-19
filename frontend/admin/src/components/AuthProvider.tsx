"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  API_URL,
  AuthUser,
  TokenResponse,
  apiFetch,
  clearTokens,
  getStoredTokens,
  saveTokens,
} from "@/lib/api";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  theme: "dark" | "light";
  toggleTheme: () => void;
  hasPermission: (perm: string) => boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const savedTheme = (localStorage.getItem("mcy_admin_theme") as "dark" | "light") || "dark";
    setTheme(savedTheme);
    document.documentElement.classList.toggle("dark", savedTheme === "dark");
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      localStorage.setItem("mcy_admin_theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
      return next;
    });
  }, []);

  useEffect(() => {
    const init = async () => {
      const { accessToken, user: cachedUser } = getStoredTokens();
      if (!accessToken) {
        setLoading(false);
        if (pathname !== "/login") router.replace("/login");
        return;
      }
      if (cachedUser) setUser(cachedUser);
      try {
        const me = await apiFetch<AuthUser>("/auth/me");
        setUser(me);
      } catch {
        clearTokens();
        setUser(null);
        if (pathname !== "/login") router.replace("/login");
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [pathname, router]);

  const login = async (email: string, password: string) => {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(body?.error?.message || "Invalid credentials");
    }
    const data = (await res.json()) as TokenResponse;
    saveTokens(data);
    setUser(data.user);
    router.replace("/");
  };

  const logout = async () => {
    const { refreshToken } = getStoredTokens();
    try {
      await apiFetch("/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
    } catch {
      // ignore network failure on logout
    }
    clearTokens();
    setUser(null);
    router.replace("/login");
  };

  const hasPermission = useCallback(
    (perm: string) => {
      if (!user) return false;
      if (user.role_name === "super_admin") return true;
      return user.permissions.includes(perm);
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{ user, loading, theme, toggleTheme, hasPermission, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
