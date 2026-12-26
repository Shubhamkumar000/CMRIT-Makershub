import { MSME_APPLICATION_STATUS_LABELS, type MsmeApplicationAction } from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Lock,
  Mail,
  MessagesSquare,
  Phone,
  Rocket,
  Send,
  StickyNote,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { msmeAPI } from "@/features/msme/api";
import { InviteLinkBox } from "./InviteLinkBox";
import { errorMessage, formatDate, formatDateTime } from "@/lib/format";

export default function AdminMsmeRequestPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["admin", "msme-app", id],
    queryFn: () => msmeAPI.application(id),
  });
  const [dialog, setDialog] = useState<"onboard" | "decline" | null>(null);
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const act = useMutation({
    mutationFn: (action: MsmeApplicationAction) => msmeAPI.act(id, action),
    onSuccess: ({ application, inviteLink: link }) => {
      if (link) setInviteLink(link);
      queryClient.setQueryData(["admin", "msme-app", id], { application });
      void queryClient.invalidateQueries({ queryKey: ["admin", "msme-apps"] });
      setDialog(null);
      setMessage("");
      setNote("");
    },
  });
  if (isLoading) return <p className="py-16 text-center text-muted-foreground">Loading…</p>;
  if (isError || !data) return <p className="text-destructive">{errorMessage(error)}</p>;
  const a = data.application;
  const open = a.status === "new" || a.status === "in_discussion";
  const rows: [string, string][] = [
    ["Udyam number", a.udyamNumber],
    ["Organisation", a.organisationType ?? "—"],
    ["Category", a.enterpriseCategory ?? "—"],
    ["Main activity", a.majorActivity ?? "—"],
    ["Industry", a.industry],
    ["Started", a.yearEstablished ? String(a.yearEstablished) : "—"],
    ["Employees", a.employees ?? "—"],
    ["Turnover", a.turnover ?? "—"],
    ["GSTIN", a.gstin || "—"],
    ["Location", [a.address, a.city, a.state].filter(Boolean).join(", ")],
  ];

  return (
    <div className="space-y-5">
      <Link
        to="/admin/msme"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={16} /> MSME partners
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {a.reference} · received {formatDate(a.createdAt)}
          </p>
          <h1 className="text-2xl font-bold">{a.businessName}</h1>
        </div>
        <span className="rounded-full bg-muted px-3 py-1 text-sm font-semibold">
          {MSME_APPLICATION_STATUS_LABELS[a.status]}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="font-bold">What they need</h2>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {a.supportOptions.map((o) => (
                <span key={o} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  {o}
                </span>
              ))}
            </div>
            {a.supportDetails && <p className="mt-3 whitespace-pre-wrap text-sm">{a.supportDetails}</p>}
          </section>
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="font-bold">The business</h2>
            <p className="mt-2 text-sm">
              <span className="font-semibold">{a.productsServices}</span>
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{a.description}</p>
            {a.website && (
              <a
                href={a.website}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary"
              >
                {a.website.replace(/^https?:\/\//, "")} <ExternalLink size={13} />
              </a>
            )}
            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-2">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 border-b pb-2">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            {a.howHeard && <p className="mt-3 text-xs text-muted-foreground">Heard about us: {a.howHeard}</p>}
          </section>
        </div>
        <aside className="space-y-4">
          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Contact</p>
            <p className="mt-1 text-lg font-bold">{a.contactName}</p>
            <p className="text-sm text-muted-foreground">{a.designation}</p>
            <div className="mt-3 space-y-1.5 text-sm">
              <a href={`mailto:${a.email}`} className="flex items-center gap-2 hover:text-primary">
                <Mail size={14} /> {a.email}
              </a>
              <a href={`tel:${a.phone}`} className="flex items-center gap-2 hover:text-primary">
                <Phone size={14} /> {a.phone}
              </a>
            </div>
          </div>
          <div className="space-y-2 rounded-2xl border bg-card p-5 shadow-sm">
            {open ? (
              <>
                {a.status === "new" && (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => act.mutate({ action: "discuss", note: "" })}
                  >
                    <MessagesSquare size={16} /> Mark as in discussion
                  </Button>
                )}
                <Button
                  className="w-full bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => {
                    act.reset();
                    setDialog("onboard");
                  }}
                >
                  <Rocket size={16} /> Onboard as partner
                </Button>
                <Button
                  variant="ghost"
                  className="w-full text-destructive"
                  onClick={() => {
                    act.reset();
                    setDialog("decline");
                  }}
                >
                  <XCircle size={16} /> Decline
                </Button>
              </>
            ) : a.status === "onboarded" ? (
              <>
                <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                  <CheckCircle2 size={16} /> Onboarded
                </p>
                <p className="text-sm text-muted-foreground">
                  {a.inviteAccepted
                    ? "Their business account is set up."
                    : a.inviteEmailSent === false
                      ? `The invitation email could not be sent (email may not be set up yet). Link created ${a.inviteSentAt ? formatDateTime(a.inviteSentAt) : ""}; valid until ${a.inviteExpiresAt ? formatDate(a.inviteExpiresAt) : ""}.`
                      : `Invitation emailed ${a.inviteSentAt ? formatDateTime(a.inviteSentAt) : ""}; valid until ${a.inviteExpiresAt ? formatDate(a.inviteExpiresAt) : ""}.`}
                </p>
                {!a.inviteAccepted && inviteLink && <InviteLinkBox link={inviteLink} emailSent={a.inviteEmailSent} />}
                {!a.inviteAccepted && (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => act.mutate({ action: "resend_invite" })}
                    disabled={act.isPending}
                  >
                    <Send size={16} />{" "}
                    {a.inviteEmailSent === false && !inviteLink
                      ? "Get a new link to share"
                      : "Send the invitation again"}
                  </Button>
                )}
                {a.businessId && (
                  <Button asChild className="w-full">
                    <Link to={`/admin/msme/businesses/${a.businessId}`}>Open the business</Link>
                  </Button>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">This request was declined.</p>
            )}
            {act.isError && <p className="text-sm text-destructive">{errorMessage(act.error)}</p>}
          </div>
          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <h3 className="font-semibold">History</h3>
            <ol className="mt-3 space-y-3 border-l pl-4 text-sm">
              {a.events
                .slice()
                .reverse()
                .map((e, i) => (
                  <li key={i}>
                    <p className="font-medium capitalize">
                      {e.action.replace(/_/g, " ")} <span className="font-normal text-muted-foreground">· {e.by}</span>
                    </p>
                    {e.message && <p className="text-muted-foreground">“{e.message}”</p>}
                    {e.note && (
                      <p className="mt-1 flex gap-1.5 rounded-md bg-amber-50 px-2 py-1 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
                        <Lock size={12} className="mt-0.5 shrink-0" /> {e.note}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">{formatDateTime(e.at)}</p>
                  </li>
                ))}
            </ol>
            <div className="mt-4 flex gap-2">
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add an internal note"
                onKeyDown={(e) => e.key === "Enter" && note.trim() && act.mutate({ action: "note", note })}
              />
              <Button
                size="icon"
                variant="outline"
                onClick={() => act.mutate({ action: "note", note })}
                disabled={!note.trim()}
                aria-label="Add note"
              >
                <StickyNote size={16} />
              </Button>
            </div>
          </div>
        </aside>
      </div>

      <Dialog
        open={dialog !== null}
        onOpenChange={(o) => {
          if (!o) setDialog(null);
          act.reset();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog === "onboard" ? `Onboard ${a.businessName}` : `Decline ${a.businessName}`}
            </DialogTitle>
            <DialogDescription>
              {dialog === "onboard"
                ? `${a.contactName} gets a welcome email with a link to set up their business account (valid 14 days).`
                : "If you write a message, it is emailed to them. Otherwise they are not told."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={
              dialog === "onboard"
                ? "A personal note for the welcome email (optional)"
                : "Message to the business (optional)"
            }
          />
          {dialog === "decline" && (
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Internal reason (only admins see this)"
            />
          )}
          {act.isError && <p className="text-sm text-destructive">{errorMessage(act.error)}</p>}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              disabled={act.isPending}
              variant={dialog === "decline" ? "destructive" : "default"}
              onClick={() =>
                act.mutate(dialog === "onboard" ? { action: "onboard", message } : { action: "decline", message, note })
              }
            >
              {act.isPending ? "Working…" : dialog === "onboard" ? "Onboard and send invitation" : "Decline"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
