import { msmeJoinSchema } from "@makershub/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Building2, Loader2, LogIn, PartyPopper } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { CampusBackdrop } from "@/components/layout/CampusBackdrop";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/features/auth/components/PasswordInput";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { errorMessage } from "@/lib/format";
import { msmeAPI } from "../api";

// The link in the onboarding email (/business/join?token=…): set a password (new account) or accept with the
// account that already uses the invited email. Afterwards the normal Login is used.
export default function JoinBusinessPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const location = useLocation();
  const { user, setUser, logout } = useAuth();
  const invite = useQuery({
    queryKey: ["msme-invite", token],
    queryFn: () => msmeAPI.invite(token),
    enabled: Boolean(token),
    retry: false,
  });
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const data = invite.data?.invite;
  useEffect(() => {
    if (data) setName(data.contactName);
  }, [data]);

  const join = useMutation({
    mutationFn: () => msmeAPI.join(token, name, password),
    onSuccess: ({ user: joined, businessId }) => {
      setUser(joined);
      navigate(`/business/${businessId}`, { replace: true });
    },
    onError: (err) => setError(errorMessage(err)),
  });
  const claim = useMutation({
    mutationFn: () => msmeAPI.claim(token),
    onSuccess: ({ businessId }) => navigate(`/business/${businessId}`, { replace: true }),
    onError: (err) => setError(errorMessage(err)),
  });

  const submit = () => {
    setError(null);
    if (password !== confirm) return setError("The two passwords don't match");
    const parsed = msmeJoinSchema.safeParse({ token, name, password });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Check the form");
    join.mutate();
  };

  const signedInAsInvitee = user && data && user.email.toLowerCase() === data.email;

  return (
    <div className="relative flex min-h-screen items-center justify-center p-4">
      <CampusBackdrop />
      <div className="w-full max-w-md rounded-3xl bg-card p-7 shadow-lift sm:p-9">
        {!token || invite.isError ? (
          <div className="text-center">
            <h1 className="text-xl font-bold">This link can't be used</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {invite.error ? errorMessage(invite.error) : "The invitation link is incomplete."}
            </p>
            <Button asChild className="mt-6">
              <Link to="/login">Go to Login</Link>
            </Button>
          </div>
        ) : invite.isLoading || !data ? (
          <Loader2 className="mx-auto animate-spin text-primary" />
        ) : (
          <>
            <div className="text-center">
              <PartyPopper className="mx-auto text-primary" size={40} />
              <h1 className="mt-3 text-2xl font-extrabold">Welcome aboard!</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                  <Building2 size={14} /> {data.businessName}
                </span>{" "}
                is now an MSME partner of the CMRIT Incubation Centre.
              </p>
            </div>

            {data.accountExists ? (
              signedInAsInvitee ? (
                <div className="mt-6 space-y-3">
                  <p className="text-center text-sm">You're logged in as {user!.email}.</p>
                  <Button className="w-full" size="lg" onClick={() => claim.mutate()} disabled={claim.isPending}>
                    {claim.isPending && <Loader2 className="animate-spin" size={16} />} Open the business dashboard
                  </Button>
                </div>
              ) : (
                <div className="mt-6 space-y-3 text-center">
                  <p className="text-sm text-muted-foreground">
                    An account with <span className="font-semibold text-foreground">{data.email}</span> already exists.
                    Log in with it to accept.
                  </p>
                  <Button
                    className="w-full"
                    size="lg"
                    onClick={async () => {
                      if (user) await logout();
                      navigate("/login", { state: { from: location.pathname + location.search } });
                    }}
                  >
                    <LogIn size={16} /> Log in as {data.email}
                  </Button>
                </div>
              )
            ) : (
              <div className="mt-6 space-y-4">
                <p className="text-center text-sm text-muted-foreground">
                  Set a password to finish. Next time, just use Login on our website.
                </p>
                <div className="space-y-1.5">
                  <Label htmlFor="j-name">Your name</Label>
                  <Input id="j-name" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="j-email">Email</Label>
                  <Input id="j-email" value={data.email} disabled />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="j-password">Password</Label>
                  <PasswordInput id="j-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                  <p className="text-xs text-muted-foreground">
                    At least 8 characters, with an uppercase letter, a lowercase letter and a number.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="j-confirm">Confirm password</Label>
                  <PasswordInput id="j-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                </div>
                <Button className="w-full" size="lg" onClick={submit} disabled={join.isPending}>
                  {join.isPending && <Loader2 className="animate-spin" size={16} />} Create account and open dashboard
                </Button>
              </div>
            )}
            {error && <p className="mt-4 text-center text-sm font-medium text-destructive">{error}</p>}
          </>
        )}
      </div>
    </div>
  );
}
