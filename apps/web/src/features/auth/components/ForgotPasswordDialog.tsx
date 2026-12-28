import { PASSWORD_RULES_MESSAGE } from "@makershub/shared";
import { KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { authAPI } from "../api";
import { FormField } from "./FormField";
import { PasswordInput } from "./PasswordInput";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; initialEmail?: string };

// Two steps: email a 6-digit code, then enter it with a new password.
export function ForgotPasswordDialog({ open, onOpenChange, initialEmail = "" }: Props) {
  const [step, setStep] = useState<"request" | "reset">("request");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setStep("request");
      setEmail(initialEmail);
      setCode("");
      setNewPassword("");
    }
  }, [open, initialEmail]);

  const run = async (action: () => Promise<{ message: string }>, onSuccess: () => void) => {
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound size={18} className="text-primary" /> Reset your password
          </DialogTitle>
          <DialogDescription>
            {step === "request"
              ? "We'll email you a 6-digit code."
              : `Enter the code sent to ${email}. It is valid for 15 minutes.`}
          </DialogDescription>
        </DialogHeader>

        {step === "request" ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                () => authAPI.forgotPassword(email),
                () => setStep("reset"),
              );
            }}
          >
            <FormField id="reset-email" label="Email">
              <Input id="reset-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </FormField>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Sending..." : "Send code"}
            </Button>
          </form>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                () => authAPI.resetPassword(email, code, newPassword),
                () => onOpenChange(false),
              );
            }}
          >
            <FormField id="reset-code" label="Code">
              <Input
                id="reset-code"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
            </FormField>
            <FormField id="reset-new-password" label="New password" hint={PASSWORD_RULES_MESSAGE}>
              <PasswordInput
                id="reset-new-password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </FormField>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="w-1/3" onClick={() => setStep("request")}>
                Back
              </Button>
              <Button type="submit" className="w-2/3" disabled={busy}>
                {busy ? "Resetting..." : "Reset password"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
