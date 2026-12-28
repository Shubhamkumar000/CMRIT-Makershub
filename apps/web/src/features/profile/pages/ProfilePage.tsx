import { ACCOUNT_TYPE_LABELS, type AccountType } from "@makershub/shared";
import { ArrowLeft, LogOut } from "lucide-react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { dashboardPathFor } from "@/features/auth/user-helpers";
import { EmailSection } from "../components/EmailSection";
import { PasswordSection } from "../components/PasswordSection";
import { ProfileDetailsForm } from "../components/ProfileDetailsForm";

const Section = ({ title, description, children }: { title: string; description?: string; children: ReactNode }) => (
  <Card className="shadow-sm">
    <CardHeader>
      <CardTitle className="text-lg">{title}</CardTitle>
      {description && <CardDescription>{description}</CardDescription>}
    </CardHeader>
    <CardContent>{children}</CardContent>
  </Card>
);

export default function ProfilePage() {
  const navigate = useNavigate();
  const { user, logoutEverywhere } = useAuth();
  if (!user) return null; // guarded by RequireAuth

  const signOutEverywhere = async () => {
    await logoutEverywhere();
    toast({ title: "Logged out on all devices" });
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-background py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <button
          onClick={() => navigate(dashboardPathFor(user))}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground text-sm"
        >
          <ArrowLeft size={16} /> Back to dashboard
        </button>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold">My profile</h1>
          {user.accountType && user.accountType !== "admin" && (
            <Badge variant="secondary">{ACCOUNT_TYPE_LABELS[user.accountType as AccountType]}</Badge>
          )}
          {user.roles.includes("msme") && <Badge variant="outline">MSME owner</Badge>}
        </div>

        <Section title="Details">
          <ProfileDetailsForm user={user} submitLabel="Save changes" />
        </Section>
        <Section title="Email" description="Used to log in and for important messages.">
          <EmailSection user={user} />
        </Section>
        <Section title="Password">
          <PasswordSection />
        </Section>
        <Section title="Devices" description="Log out everywhere you're signed in, including this device.">
          <Button variant="outline" className="gap-2" onClick={signOutEverywhere}>
            <LogOut size={16} /> Log out on all devices
          </Button>
        </Section>
      </div>
    </div>
  );
}
