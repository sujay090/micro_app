import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiError, authApi } from "../api/client";
import type { EmployeeUser } from "../api/types";

type AuthContextValue = {
  user: EmployeeUser | null;
  loading: boolean;
  initialError: string | null;
  loginAgent: (identifier: string, password: string) => Promise<void>;
  loginMember: (mobile: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  expireSession: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const agentAppPermissions = [
  "members.create",
  "members.read",
  "personal_loans.create",
  "personal_loans.read",
  "personal_loans.verify",
  "personal_loans.approve",
];

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<EmployeeUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [initialError, setInitialError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void authApi.currentUser()
      .then(({ user: current }) => {
        if (mounted && (current.role === "employee" || current.role === "member")) {
          setUser(current);
        }
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) return;
        if (mounted) {
          setInitialError(
            error instanceof Error ? error.message : "Could not restore the session.",
          );
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const loginAgent = useCallback(async (identifier: string, password: string) => {
    const result = await authApi.agentLogin(identifier, password);
    if (result.user.role !== "employee") {
      await authApi.logout();
      throw new Error("This sign-in is for active agent accounts only.");
    }
    if (!agentAppPermissions.some((permission) => result.user.permissions.includes(permission))) {
      await authApi.logout();
      throw new Error("Your agent account has no permissions for the mobile app.");
    }
    setInitialError(null);
    setUser(result.user);
  }, []);

  const loginMember = useCallback(async (mobile: string, password: string) => {
    const result = await authApi.memberLogin(mobile, password);
    if (result.user.role !== "member") {
      await authApi.logout();
      throw new Error("This sign-in is for member accounts only.");
    }
    setInitialError(null);
    setUser(result.user);
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
  }, []);
  const expireSession = useCallback(() => setUser(null), []);

  const value = useMemo(
    () => ({
      user,
      loading,
      initialError,
      loginAgent,
      loginMember,
      logout,
      expireSession,
    }),
    [
      user,
      loading,
      initialError,
      loginAgent,
      loginMember,
      logout,
      expireSession,
    ],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
