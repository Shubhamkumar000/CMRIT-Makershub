import type { AuthUser } from "@makershub/shared";
import { BadgeCheck, MailWarning } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { authAPI, profileAPI } from "@/features/auth/api";
import { FormField } from "@/features/auth/components/FormField";
import { useAuth } from "@/features/auth/hooks/useAuth";

// Shows the email and its verification state; changes it (with verification).
export function EmailSection({ user }: { user: AuthUser }) {
  const { setUser, settings } = useAuth();
  const [newEmail, setNewEmail] = useState("");
  const [busy, setBusy] = useState(false);

  const change = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const { user: updated, message } = await profileAPI.changeEmail(newEmail);
      setUser(updated);
      setNewEmail("");
      toast({ title: message });
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : "Could not change email", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    try {
      const { message } = await authAPI.resendVerification(user.pendingEmail ?? user.email);
      toast({ title: message });
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : "Could not resend", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{user.email}</span>
        {user.emailVerified ? (
          <Badge className="gap-1 bg-green-600 hover:bg-green-600">
            <BadgeCheck size={12} /> Verified
          </Badge>
        ) : (
          <Badge variant="outline" className="gap-1 border-amber-400 text-amber-700">
            <MailWarning size={12} /> Not verified
          </Badge>
        )}
      </div>
      {user.pendingEmail && (
        <p className="text-sm text-muted-foreground">
          Waiting for you to confirm <strong>{user.pendingEmail}</strong> from the link we emailed.
        </p>
      )}
      {settings.emailEnabled && (!user.emailVerified || user.pendingEmail) && (
        <button onClick={resend} className="text-sm text-primary hover:underline">
          Resend the verification link
        </button>
      )}
      <form onSubmit={change} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <FormField id="new-email" label="Change email">
            <Input
              id="new-email"
              type="email"
              placeholder="new@example.com"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              required
            />
          </FormField>
        </div>
        <Button type="submit" variant="outline" disabled={busy || !newEmail}>
          {busy ? "Saving..." : "Change email"}
        </Button>
      </form>
    </div>
  );
}
