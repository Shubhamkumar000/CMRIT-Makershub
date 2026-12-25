import { PASSWORD_RULES_MESSAGE } from "@makershub/shared";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { profileAPI } from "@/features/auth/api";
import { FormField } from "@/features/auth/components/FormField";
import { PasswordInput } from "@/features/auth/components/PasswordInput";
import { useAuth } from "@/features/auth/hooks/useAuth";

// With email set up: an emailed code confirms the change. Until then: the current password does.
export function PasswordSection() {
  const { settings } = useAuth();
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const attempt = async (action: () => Promise<{ message: string }>, onSuccess: () => void) => {
    setBusy(true);
    try {
      const { message } = await action();
      toast({ title: message });
      onSuccess();
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : "Something went wrong", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  if (settings.emailEnabled && !codeSent) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">We'll email you a code to confirm it's you.</p>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => attempt(profileAPI.requestPasswordCode, () => setCodeSent(true))}
        >
          {busy ? "Sending..." : "Send me a code"}
        </Button>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void attempt(
          () =>
            profileAPI.changePassword(settings.emailEnabled ? { newPassword, code } : { newPassword, currentPassword }),
          () => {
            setCodeSent(false);
            setCode("");
            setCurrentPassword("");
            setNewPassword("");
          },
        );
      }}
    >
      {settings.emailEnabled ? (
        <FormField id="password-code" label="Code from your email">
          <Input
            id="password-code"
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
        </FormField>
      ) : (
        <FormField id="current-password" label="Current password">
          <PasswordInput
            id="current-password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </FormField>
      )}
      <FormField id="new-password" label="New password" hint={PASSWORD_RULES_MESSAGE}>
        <PasswordInput
          id="new-password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
        />
      </FormField>
      <Button type="submit" disabled={busy}>
        {busy ? "Changing..." : "Change password"}
      </Button>
    </form>
  );
}
