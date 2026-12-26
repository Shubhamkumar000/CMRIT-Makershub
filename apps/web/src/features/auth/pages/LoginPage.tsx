import { PASSWORD_RULES_MESSAGE, registerSchema, type RegisterInput } from "@makershub/shared";
import { ArrowLeft, LogIn, MailCheck, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { zodResolver } from "@/lib/form";
import { ApiError } from "@/lib/http";
import { authAPI } from "../api";
import { ForgotPasswordDialog } from "../components/ForgotPasswordDialog";
import { FormField } from "../components/FormField";
import { PasswordInput } from "../components/PasswordInput";
import { ProfileFields, profileDefaults, type ProfileFormValues } from "../components/ProfileFields";
import { useAuth } from "../hooks/useAuth";
import { dashboardPathFor, isAdminUser } from "../user-helpers";

type Mode = "login" | "register";

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isLoading } = useAuth();
  const [mode, setMode] = useState<Mode>(
    new URLSearchParams(location.search).get("mode") === "register" ? "register" : "login",
  );
  const [registered, setRegistered] = useState<{ email: string; emailSent: boolean } | null>(null);
  const [loginEmail, setLoginEmail] = useState("");
  const from = (location.state as { from?: string } | null)?.from;

  // Already logged in: go where they were heading, or to their dashboard.
  useEffect(() => {
    if (!isLoading && user) {
      if (isAdminUser(user)) navigate("/admin", { replace: true });
      else if (!user.profileComplete) navigate("/complete-profile", { replace: true, state: { from } });
      else navigate(from ?? dashboardPathFor(user), { replace: true });
    }
  }, [isLoading, user, from, navigate]);

  return (
    <div className="min-h-screen bg-background py-12 px-4">
      <div className="max-w-lg mx-auto">
        <button
          onClick={() => navigate("/")}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 text-sm"
        >
          <ArrowLeft size={16} /> Back to Home
        </button>

        {registered ? (
          <RegisteredNotice
            email={registered.email}
            emailSent={registered.emailSent}
            onContinue={() => {
              setLoginEmail(registered.email);
              setRegistered(null);
              setMode("login");
            }}
          />
        ) : (
          <Card className="border-border shadow-xl">
            <CardHeader>
              <CardTitle className="text-2xl font-bold">
                {mode === "login" ? "Log in" : "Create your account"}
              </CardTitle>
              <CardDescription>
                {mode === "login"
                  ? "Book equipment, report issues and track your applications."
                  : "Students and faculty register with their @cmrit.ac.in email."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {mode === "login" ? (
                <LoginForm initialEmail={loginEmail} />
              ) : (
                <RegisterForm onRegistered={setRegistered} />
              )}
              <p className="text-center text-sm text-muted-foreground mt-6">
                {mode === "login" ? "New here?" : "Already have an account?"}{" "}
                <button
                  onClick={() => setMode(mode === "login" ? "register" : "login")}
                  className="text-primary font-medium hover:underline"
                >
                  {mode === "login" ? "Create an account" : "Log in"}
                </button>
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

function LoginForm({ initialEmail }: { initialEmail: string }) {
  const { login } = useAuth();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [unverified, setUnverified] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setUnverified(false);
    try {
      await login(email, password); // the page redirects once the user is set
    } catch (error) {
      if (error instanceof ApiError && error.code === "EMAIL_NOT_VERIFIED") setUnverified(true);
      toast({ title: error instanceof Error ? error.message : "Login failed", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const resend = () => resendVerification(email);

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField id="login-email" label="Email">
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </FormField>
        <FormField id="login-password" label="Password">
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </FormField>
        <div className="flex justify-end">
          <button type="button" onClick={() => setForgotOpen(true)} className="text-xs text-primary hover:underline">
            Forgot password?
          </button>
        </div>
        {unverified && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            Your email address isn't verified yet.{" "}
            <button type="button" onClick={resend} className="font-semibold underline">
              Resend the verification link
            </button>
          </div>
        )}
        <Button type="submit" className="w-full gap-2" disabled={submitting}>
          <LogIn size={16} /> {submitting ? "Logging in..." : "Log in"}
        </Button>
      </form>
      {/* Outside the form: the dialog's own form must not also submit the login. */}
      <ForgotPasswordDialog open={forgotOpen} onOpenChange={setForgotOpen} initialEmail={email} />
    </>
  );
}

async function resendVerification(email: string) {
  try {
    const { message } = await authAPI.resendVerification(email);
    toast({ title: "Verification email", description: message });
  } catch (error) {
    toast({ title: error instanceof Error ? error.message : "Could not resend", variant: "destructive" });
  }
}

function RegisterForm({ onRegistered }: { onRegistered: (result: { email: string; emailSent: boolean }) => void }) {
  const { register: createAccount } = useAuth();
  const {
    control,
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver<ProfileFormValues>(registerSchema),
    defaultValues: { ...profileDefaults({}), password: "" },
    // Hidden fields (other account types) are left out of the submitted values.
    shouldUnregister: true,
  });
  const accountType = watch("accountType");

  const onSubmit = async (values: ProfileFormValues) => {
    try {
      const result = await createAccount(values as RegisterInput);
      onRegistered({ email: values.email, emailSent: result.verificationEmailSent });
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors.length > 0) {
        for (const field of error.fieldErrors) {
          if (field.path && field.msg) setError(field.path as keyof ProfileFormValues, { message: field.msg });
        }
      }
      toast({ title: error instanceof Error ? error.message : "Registration failed", variant: "destructive" });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <ProfileFields control={control} register={register} errors={errors} accountType={accountType} />
      <FormField id="password" label="Password" error={errors.password?.message} hint={PASSWORD_RULES_MESSAGE}>
        <PasswordInput id="password" autoComplete="new-password" {...register("password")} />
      </FormField>
      <Button type="submit" className="w-full gap-2" disabled={isSubmitting}>
        <UserPlus size={16} /> {isSubmitting ? "Creating account..." : "Register"}
      </Button>
    </form>
  );
}

function RegisteredNotice({
  email,
  emailSent,
  onContinue,
}: {
  email: string;
  emailSent: boolean;
  onContinue: () => void;
}) {
  const { settings } = useAuth();
  const resend = () => resendVerification(email);
  const failed = settings.emailEnabled && !emailSent;

  return (
    <Card className="border-border shadow-xl text-center">
      <CardHeader>
        <MailCheck className="mx-auto text-primary" size={40} />
        <CardTitle className="text-2xl font-bold">
          {settings.emailVerificationRequired ? "Check your email" : "Account created"}
        </CardTitle>
        <CardDescription>
          {failed
            ? settings.emailVerificationRequired
              ? `Your account is created, but we couldn't send the verification email to ${email}. Try "Resend" in a minute; if it still doesn't arrive, contact the MakerSpace team.`
              : `You can log in now. We couldn't send the email to verify ${email}; you can resend it later from your profile.`
            : settings.emailVerificationRequired
              ? `We sent a verification link to ${email}. Click it, then log in.`
              : settings.emailEnabled
                ? `You can log in now. We also sent a link to ${email} to verify your address.`
                : "You can log in now."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Button className="w-full" onClick={onContinue}>
          Go to log in
        </Button>
        {settings.emailEnabled && (
          <button onClick={resend} className="text-sm text-primary hover:underline">
            Didn't get the email? Resend it
          </button>
        )}
      </CardContent>
    </Card>
  );
}
