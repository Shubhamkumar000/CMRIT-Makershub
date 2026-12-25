import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { dashboardPathFor, isAdminUser } from "@/features/auth/user-helpers";
import { EmailSection } from "../components/EmailSection";
import { ProfileDetailsForm } from "../components/ProfileDetailsForm";

// Shown once to accounts created before account types existed.
export default function CompleteProfilePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const from = (location.state as { from?: string } | null)?.from;

  useEffect(() => {
    if (user && (isAdminUser(user) || user.profileComplete))
      navigate(from ?? dashboardPathFor(user), { replace: true });
  }, [user, from, navigate]);

  if (!user) return null; // guarded by RequireAuth

  return (
    <div className="min-h-screen bg-background py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <Card className="shadow-xl">
          <CardHeader>
            <CardTitle className="text-2xl">Complete your profile</CardTitle>
            <CardDescription>
              We've updated how accounts work. Tell us whether you're a student, faculty member or visitor to continue.
              Your bookings, tickets and applications are all still here.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileDetailsForm user={user} submitLabel="Save and continue" />
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">Your email</CardTitle>
            <CardDescription>Students and faculty need their @cmrit.ac.in address.</CardDescription>
          </CardHeader>
          <CardContent>
            <EmailSection user={user} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
