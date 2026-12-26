import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Lock, ShieldAlert, KeyRound, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/features/auth/hooks/useAuth";

const AdminLogin = () => {
  const navigate = useNavigate();
  const location = useLocation();
  // Back to the admin page they opened, e.g. /admin/users.
  const from = (location.state as { from?: string } | null)?.from;
  const target = from?.startsWith("/admin") ? from : "/admin";
  const { user, adminLogin } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isForgotOpen, setIsForgotOpen] = useState(false);

  useEffect(() => {
    if (user?.accountType === "admin") navigate(target, { replace: true });
  }, [user, navigate, target]);

  const handleLogin = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await adminLogin(username, password);
      navigate(target, { replace: true });
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : "Login failed", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <button
          onClick={() => navigate("/")}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-8 transition-colors"
        >
          <ArrowLeft size={18} /> Back to Home
        </button>
        <div className="bg-card rounded-2xl border border-border shadow-xl p-8 space-y-6">
          <div className="flex items-center gap-3 justify-center">
            <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center">
              <Lock className="text-primary-foreground" size={22} />
            </div>
          </div>
          <h1 className="text-2xl font-bold text-center text-foreground">Admin Login</h1>
          <p className="text-sm text-center text-muted-foreground">For the MakerSpace and incubation centre team</p>

          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void handleLogin();
            }}
          >
            <div>
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                placeholder="Enter username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <div className="flex justify-between items-center mb-1">
                <Label htmlFor="password">Password</Label>
                <button
                  type="button"
                  onClick={() => setIsForgotOpen(true)}
                  className="text-xs text-primary font-medium hover:underline focus:outline-none"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter password"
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
            </div>
            <Button
              type="submit"
              size="lg"
              className="w-full text-lg py-6 rounded-xl font-semibold"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Logging in..." : "Login"}
            </Button>
          </form>
        </div>
      </div>

      {/* Admin Forgot Password Dialog */}
      <Dialog open={isForgotOpen} onOpenChange={setIsForgotOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <KeyRound className="text-primary" size={20} />
              Admin Password Recovery
            </DialogTitle>
            <DialogDescription>Information on resetting administrator access credentials.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex items-start gap-3 p-3 bg-muted rounded-lg border text-sm">
              <ShieldAlert className="text-amber-500 shrink-0 mt-0.5" size={18} />
              <div>
                <p className="font-semibold mb-1">Administrative Access Security</p>
                <p className="text-muted-foreground text-xs leading-relaxed">
                  Administrator credentials are securely managed through system environment settings. If you have lost
                  access to the admin account, please contact the system administrator or update the{" "}
                  <code className="bg-background px-1 py-0.5 rounded border">ADMIN_PASSWORD</code> configuration
                  variable in the backend system settings.
                </p>
              </div>
            </div>
            <Button className="w-full" onClick={() => setIsForgotOpen(false)}>
              Got it
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminLogin;
