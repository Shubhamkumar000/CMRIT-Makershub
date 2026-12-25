import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { authAPI } from "../api";
import { useAuth } from "../hooks/useAuth";

// Opened from the link in the verification email.
export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { user, refreshUser } = useAuth();
  const [state, setState] = useState<"working" | "done" | "failed">("working");
  const [message, setMessage] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // React strict mode runs effects twice in development; the link is single-use.
    started.current = true;
    const token = params.get("token");
    if (!token) {
      setState("failed");
      setMessage("This verification link is incomplete.");
      return;
    }
    authAPI
      .verifyEmail(token)
      .then(async ({ message: text }) => {
        setMessage(text);
        setState("done");
        await refreshUser();
      })
      .catch((error: unknown) => {
        setMessage(error instanceof Error ? error.message : "Verification failed.");
        setState("failed");
      });
  }, [params, refreshUser]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <Card className="max-w-md w-full text-center shadow-xl">
        <CardHeader>
          {state === "working" && <Loader2 className="mx-auto animate-spin text-primary" size={40} />}
          {state === "done" && <CheckCircle2 className="mx-auto text-green-600" size={40} />}
          {state === "failed" && <XCircle className="mx-auto text-destructive" size={40} />}
          <CardTitle className="text-2xl">
            {state === "working" ? "Verifying your email..." : state === "done" ? "Email verified" : "Couldn't verify"}
          </CardTitle>
          <CardDescription>{message}</CardDescription>
        </CardHeader>
        {state !== "working" && (
          <CardContent>
            <Button asChild className="w-full">
              <Link to={user ? "/profile" : "/login"}>{user ? "Go to my profile" : "Log in"}</Link>
            </Button>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
