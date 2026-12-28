import type { ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { dashboardPathFor, isAdminUser } from "@/features/auth/user-helpers";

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
  if (isAdminUser(user)) return <Navigate to="/admin" replace />;
  if (!user.profileComplete) {
    return <Navigate to="/complete-profile" replace state={{ from: location.pathname + location.search }} />;
  }
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <FullPageMessage text="Checking your session..." />;
  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname + location.search }} />;
  if (!isAdminUser(user)) {
    // Logged in as a member: explain instead of showing the admin login.
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
        <p className="text-lg font-semibold text-foreground">This page is for the MakerSpace admin.</p>
        <p className="text-sm text-muted-foreground">You're logged in as {user.name}.</p>
        <Button asChild>
          <Link to={dashboardPathFor(user)}>Go to my dashboard</Link>
        </Button>
      </div>
    );
  }
  return <>{children}</>;
}

// Member pages that make no sense for the admin account (profile, booking, applying): the admin goes to /admin.
export function RedirectAdmin({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (isAdminUser(user)) return <Navigate to="/admin" replace />;
  return <>{children}</>;
}
