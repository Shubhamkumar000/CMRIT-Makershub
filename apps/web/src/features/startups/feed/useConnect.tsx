import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { isAdminUser } from "@/features/auth/user-helpers";
import { useToast } from "@/hooks/use-toast";
import { ConnectDialog } from "./ConnectDialog";

type Target = { slug: string; name: string };

// "Say something to the founder". Anyone can browse; writing needs an account, so a visitor is sent to log in and
// brought back to the same startup with the form open (?s=<slug>&connect=1).
export function useConnect(returnPath: (target: Target) => string) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const [target, setTarget] = useState<Target | null>(null);

  const open = (startup: Target) => {
    if (!user) {
      navigate("/login", { state: { from: returnPath(startup) } });
      return;
    }
    if (isAdminUser(user)) {
      toast({ title: "Use the admin area", description: "Admins contact startups from Admin → Startups." });
      return;
    }
    if (!user.profileComplete) {
      navigate("/complete-profile", { state: { from: location.pathname + location.search } });
      return;
    }
    setTarget(startup);
  };

  const dialog = <ConnectDialog startup={target} onOpenChange={(o) => !o && setTarget(null)} />;
  return { open, dialog };
}
