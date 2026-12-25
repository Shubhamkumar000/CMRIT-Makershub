import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { isAdminUser } from "@/features/auth/user-helpers";

const FullPageMessage = ({ text }: { text: string }) => (
  <div className="min-h-screen bg-background flex items-center justify-center">
    <p className="text-muted-foreground animate-pulse text-lg">{text}</p>
  </div>
);

// Any logged-in user. Sends others to the login page and back here afterwards.
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <FullPageMessage text="Checking your session..." />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

// Students, faculty and visitors with a completed profile.
export function RequireMember({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <FullPageMessage text="Checking your session..." />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (isAdminUser(user)) return <Navigate to="/admin/dashboard" replace />;
  if (!user.profileComplete) return <Navigate to="/complete-profile" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <FullPageMessage text="Checking your session..." />;
  if (!isAdminUser(user)) return <Navigate to="/admin/login" replace />;
  return <>{children}</>;
}
