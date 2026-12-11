import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiFetch } from "@/lib/api";
import { socket } from "@/lib/socket";

export type UserRole = "admin" | "technician";

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const response = await apiFetch("/api/auth/me", { cache: "no-store" });
      const payload = await response.json() as { user: AuthUser | null };
      if (!response.ok) throw new Error("Gagal memeriksa sesi login.");
      setUser(payload.user ?? null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Defer the initial async session check until after the effect commit.
    // This avoids a synchronous state update during effect execution.
    void Promise.resolve().then(refreshUser);

    const handleExpired = () => setUser(null);
    window.addEventListener("ipsrs:auth-expired", handleExpired);
    return () => window.removeEventListener("ipsrs:auth-expired", handleExpired);
  }, [refreshUser]);

  const login = useCallback(async (username: string, password: string) => {
    const response = await apiFetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const payload = await response.json().catch(() => null) as {
      user?: AuthUser;
      message?: string;
    } | null;

    if (!response.ok || !payload?.user) {
      throw new Error(payload?.message ?? "Login gagal.");
    }

    setUser(payload.user);
    // Reconnect so the Socket.IO handshake carries the new HttpOnly session cookie.
    socket.disconnect();
    socket.connect();
    return payload.user;
  }, []);

  const logout = useCallback(async () => {
    const response = await apiFetch("/api/auth/logout", { method: "POST" });
    const payload = await response.json().catch(() => null) as { message?: string } | null;
    if (!response.ok) throw new Error(payload?.message ?? "Logout gagal.");
    socket.emit("remote-serial:logout");
    setUser(null);
    // Reconnect without the revoked session cookie.
    socket.disconnect();
    socket.connect();
  }, []);

  const value = useMemo(() => ({ user, loading, login, logout, refreshUser }), [
    user,
    loading,
    login,
    logout,
    refreshUser,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- Context hooks are intentionally exported with the provider.
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth harus digunakan di dalam AuthProvider.");
  return context;
}
