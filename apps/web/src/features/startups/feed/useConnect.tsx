import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { isAdminUser } from "@/features/auth/user-helpers";
import { useToast } from "@/hooks/use-toast";
import { startupsAPI } from "../api";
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
  // The signed-in member's own startups: writing to your own team from the feed makes no sense.
  const mine = useQuery({
    queryKey: ["startups", "mine"],
    queryFn: startupsAPI.mine,
    enabled: Boolean(user) && !isAdminUser(user),
  });

  const open = (startup: Target) => {
    if (!user) {
      navigate("/login", { state: { from: returnPath(startup) } });
      return;
    }
    if (isAdminUser(user)) {
      toast({ title: "Use the admin area", description: "Admins contact startups from Admin → Startups." });
      return;
    }
    if (mine.data?.startups.some((s) => s.slug === startup.slug && s.viewerRole !== "mentor")) {
      toast({
        title: "This is your startup",
        description: "Messages from the feed arrive in your dashboard's From the feed.",
      });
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
