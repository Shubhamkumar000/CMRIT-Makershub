import { connectRequestSchema, type ConnectRequestInput } from "@makershub/shared";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { errorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";
import { startupsAPI } from "../api";

export const CONNECT_DRAFT_KEY = "mh.connect-draft";

type Props = {
  startup: { slug: string; name: string } | null;
  onOpenChange: (open: boolean) => void;
};

function YesNo({ label, value, onChange }: { label: string; value: boolean | null; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5">
      <span className="text-sm font-medium">{label}</span>
      <div className="inline-flex rounded-lg bg-muted p-0.5">
        {[true, false].map((option) => (
          <button
            key={String(option)}
            type="button"
            onClick={() => onChange(option)}
            className={cn(
              "rounded-md px-3.5 py-1 text-sm font-semibold transition",
              value === option ? "bg-white text-foreground shadow" : "text-muted-foreground",
            )}
          >
            {option ? "Yes" : "No"}
          </button>
        ))}
      </div>
    </div>
  );
}

// "Say something to the founder": a message plus the sender's details, which the founder uses to contact them.
export function ConnectDialog({ startup, onOpenChange }: Props) {
  const { user } = useAuth();
  const [message, setMessage] = useState("");
  const [join, setJoin] = useState<boolean | null>(null);
  const [mentor, setMentor] = useState<boolean | null>(null);
  const [contact, setContact] = useState({
    name: "",
    institution: "",
    designation: "",
    place: "",
    phone: "",
    email: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!startup || !user) return;
    setSent(false);
    setError(null);
    const cmrit = user.accountType === "student" || user.accountType === "faculty";
    setContact({
      name: user.name,
      institution: cmrit ? "CMRIT" : (user.institution ?? ""),
      designation:
        user.accountType === "student"
          ? "Student"
          : user.accountType === "faculty"
            ? `Faculty, ${user.department ?? ""}`.replace(/, $/, "")
            : "",
      place: user.place ?? (cmrit ? "Bengaluru" : ""),
      phone: user.phone ?? "",
      email: user.email,
    });
    // A message typed before logging in is kept.
    const draft = sessionStorage.getItem(CONNECT_DRAFT_KEY);
    if (draft) {
      try {
        const saved = JSON.parse(draft) as { slug: string; message: string };
        if (saved.slug === startup.slug) setMessage(saved.message);
      } catch {
        // Ignore a broken draft.
      }
      sessionStorage.removeItem(CONNECT_DRAFT_KEY);
    }
  }, [startup, user]);

  const send = async () => {
    if (!startup) return;
    setError(null);
    if (join === null || mentor === null) return setError("Answer both questions.");
    const input: ConnectRequestInput = { message, wantsToJoin: join, wantsToMentor: mentor, ...contact };
    const parsed = connectRequestSchema.safeParse(input);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Check the form");
    setSending(true);
    try {
      await startupsAPI.connect(startup.slug, parsed.data);
      setSent(true);
      setMessage("");
      setJoin(null);
      setMentor(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const field = (key: keyof typeof contact, label: string, type = "text") => (
    <div className="space-y-1">
      <Label htmlFor={`c-${key}`} className="text-xs">
        {label}
      </Label>
      <Input
        id={`c-${key}`}
        type={type}
        value={contact[key]}
        onChange={(e) => setContact((c) => ({ ...c, [key]: e.target.value }))}
      />
    </div>
  );

  return (
    <Dialog open={Boolean(startup)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        {sent ? (
          <div className="py-6 text-center">
            <CheckCircle2 className="mx-auto text-emerald-500" size={52} strokeWidth={1.5} />
            <h3 className="mt-3 text-lg font-bold">Sent to {startup?.name}</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              The founder will contact you if they'd like to take it forward.
            </p>
            <Button className="mt-6" onClick={() => onOpenChange(false)}>
              Back to the feed
            </Button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Say something to {startup?.name}</DialogTitle>
              <DialogDescription>Your message and contact details go to the founder.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="relative">
                <Textarea
                  autoFocus
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Say something to the founder…"
                  className="resize-none pb-6"
                />
                <span className="pointer-events-none absolute bottom-1.5 right-2.5 text-[11px] text-muted-foreground">
                  {message.length}/2000
                </span>
              </div>
              <YesNo label="Do you want to join this startup?" value={join} onChange={setJoin} />
              <YesNo label="Do you want to mentor this startup?" value={mentor} onChange={setMentor} />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {field("name", "Your name")}
                {field("institution", "Institution or company")}
                {field("designation", "Designation")}
                {field("place", "Place")}
                {field("phone", "Phone", "tel")}
                {field("email", "Email", "email")}
              </div>
              {error && <p className="text-sm font-medium text-destructive">{error}</p>}
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">Your contact details will be shared with the founder.</p>
                <Button onClick={send} disabled={sending}>
                  {sending ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />} Send
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
