import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, UserPlus, LogIn, KeyRound, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/features/auth/hooks/useAuth";

const StudentLogin = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { login, register, requestPasswordReset, resetPassword } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Forgot password modal state
  const [isForgotOpen, setIsForgotOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState<"request" | "reset">("request");
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!email || !password || (isRegister && !name)) {
      toast({ title: "Please fill all fields", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);

    try {
      if (isRegister) {
        const result = await register({ name, email, password });
        if (!result.success) {
          toast({ title: result.error || "Registration failed", variant: "destructive" });
          return;
        }
        toast({ title: "Account created! Please log in." });
        setIsRegister(false);
      } else {
        const result = await login(email, password);
        if (!result.success) {
          toast({ title: result.error || "Invalid credentials", variant: "destructive" });
          return;
        }
        toast({ title: `Welcome, ${result.user?.name}!` });
        navigate("/student/dashboard");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail) {
      toast({ title: "Please enter your email", variant: "destructive" });
      return;
    }
    setIsResetting(true);
    try {
      const res = await requestPasswordReset(resetEmail);
      if (res.success) {
        toast({
          title: "Check your email",
          description: `If an account exists for ${resetEmail}, a 6-digit verification code has been sent to it. The code is valid for 15 minutes.`,
        });
        setForgotStep("reset");
      } else {
        toast({ title: res.error || "Failed to request reset", variant: "destructive" });
      }
    } finally {
      setIsResetting(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetCode || !newPassword) {
      toast({ title: "Please fill all fields", variant: "destructive" });
      return;
    }
    if (newPassword.length < 6) {
      toast({ title: "Password must be at least 6 characters", variant: "destructive" });
      return;
    }
    setIsResetting(true);
    try {
      const res = await resetPassword(resetEmail, resetCode, newPassword);
      if (res.success) {
        toast({ title: "Password reset successful!", description: "You can now log in with your new password." });
        setIsForgotOpen(false);
        setPassword(newPassword);
        setEmail(resetEmail);
        setResetCode("");
        setNewPassword("");
      } else {
        toast({ title: res.error || "Failed to reset password", variant: "destructive" });
      }
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <button
          onClick={() => navigate("/")}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 text-sm"
        >
          <ArrowLeft size={16} /> Back to Home
        </button>
        <Card className="border-border shadow-xl">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl font-bold">{isRegister ? "Create Account" : "Student Login"}</CardTitle>
            <CardDescription>
              {isRegister ? "Register to report & track issues" : "Login to access your tickets"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {isRegister && <Input placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} />}
              <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <div className="space-y-1">
                <div className="relative">
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors focus:outline-none"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {!isRegister && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(email);
                        setForgotStep("request");
                        setIsForgotOpen(true);
                      }}
                      className="text-xs text-primary font-medium hover:underline focus:outline-none"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}
              </div>
              <Button type="submit" className="w-full gap-2" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>{isRegister ? <UserPlus size={16} /> : <LogIn size={16} />} Processing...</>
                ) : isRegister ? (
                  <>
                    <UserPlus size={16} /> Create Account
                  </>
                ) : (
                  <>
                    <LogIn size={16} /> Login
                  </>
                )}
              </Button>
            </form>
            <p className="text-sm text-center mt-4 text-muted-foreground">
              {isRegister ? "Already have an account?" : "Don't have an account?"}{" "}
              <button onClick={() => setIsRegister(!isRegister)} className="text-primary font-medium hover:underline">
                {isRegister ? "Login" : "Register"}
              </button>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Forgot Password Dialog */}
      <Dialog open={isForgotOpen} onOpenChange={setIsForgotOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <KeyRound className="text-primary" size={20} />
              Reset Password
            </DialogTitle>
            <DialogDescription>
              {forgotStep === "request"
                ? "Enter your registered email address to receive a password reset verification code."
                : `Enter the verification code sent for ${resetEmail} and choose a new password.`}
            </DialogDescription>
          </DialogHeader>

          {forgotStep === "request" ? (
            <form onSubmit={handleRequestReset} className="space-y-4 pt-2">
              <Input
                type="email"
                placeholder="Enter your email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                required
              />
              <Button type="submit" className="w-full" disabled={isResetting}>
                {isResetting ? "Sending code..." : "Get Reset Code"}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleConfirmReset} className="space-y-4 pt-2">
              <Input
                type="text"
                placeholder="Enter 6-digit reset code"
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value)}
                required
              />
              <div className="relative">
                <Input
                  type={showNewPassword ? "text" : "password"}
                  placeholder="Enter new password (min 6 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors focus:outline-none"
                  aria-label={showNewPassword ? "Hide password" : "Show password"}
                >
                  {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="w-1/3" onClick={() => setForgotStep("request")}>
                  Back
                </Button>
                <Button type="submit" className="w-2/3 gap-2" disabled={isResetting}>
                  {isResetting ? (
                    "Updating..."
                  ) : (
                    <>
                      <CheckCircle2 size={16} /> Update Password
                    </>
                  )}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default StudentLogin;
