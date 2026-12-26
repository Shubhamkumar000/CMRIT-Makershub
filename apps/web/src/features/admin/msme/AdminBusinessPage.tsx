import { BUSINESS_STATUSES, BUSINESS_STATUS_LABELS, type BusinessStatus, type BusinessView } from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Save, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { msmeAPI } from "@/features/msme/api";
import { InviteLinkBox } from "./InviteLinkBox";
import { BusinessContext, useBusiness } from "@/features/msme/dashboard/context";
import { BUSINESS_SECTIONS } from "@/features/msme/dashboard/nav";
import {
  BusinessMeetings,
  BusinessMessages,
  BusinessOverview,
  BusinessProfile,
  BusinessRequests,
} from "@/features/msme/dashboard/sections";
import { Panel, SectionHeader } from "@/features/startups/dashboard/sections/common";
import { toast } from "@/hooks/use-toast";
import { errorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";

function Manage() {
  const { business, setBusiness } = useBusiness();
  const [notes, setNotes] = useState(business.adminNotes ?? "");
  useEffect(() => setNotes(business.adminNotes ?? ""), [business.adminNotes]);
  const save = useMutation({
    mutationFn: (input: { status?: BusinessStatus; adminNotes?: string }) => msmeAPI.update(business.id, input),
    onSuccess: ({ business: b }) => setBusiness(b),
  });
  return (
    <div className="space-y-6">
      <SectionHeader title="Manage" description="Only admins see this." />
      <Panel>
        <h2 className="font-bold">Partnership status</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Paused and closed partners can't send new support requests. Closed partners' dashboards become read-only.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {BUSINESS_STATUSES.map((s) => (
            <Button
              key={s}
              variant={business.status === s ? "default" : "outline"}
              size="sm"
              onClick={() => save.mutate({ status: s })}
            >
              {BUSINESS_STATUS_LABELS[s]}
            </Button>
          ))}
        </div>
      </Panel>
      <Panel>
        <h2 className="font-bold">Admin notes</h2>
        <Textarea className="mt-3" rows={6} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="mt-3 flex justify-end">
          <Button onClick={() => save.mutate({ adminNotes: notes })} disabled={notes === (business.adminNotes ?? "")}>
            <Save size={16} /> Save notes
          </Button>
        </div>
        {save.isError && <p className="mt-2 text-sm text-destructive">{errorMessage(save.error)}</p>}
      </Panel>
    </div>
  );
}

const PANELS: Record<string, () => JSX.Element> = {
  overview: BusinessOverview,
  requests: BusinessRequests,
  meetings: BusinessMeetings,
  messages: BusinessMessages,
  profile: BusinessProfile,
  manage: Manage,
};

export default function AdminBusinessPage() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["admin", "business", id], queryFn: () => msmeAPI.get(id) });
  const tab = params.get("tab") ?? "overview";
  if (query.isLoading) return <p className="py-16 text-center text-muted-foreground">Loading…</p>;
  if (query.isError || !query.data) return <p className="text-destructive">{errorMessage(query.error)}</p>;
  const business = query.data.business;
  const tabs = [
    ...BUSINESS_SECTIONS.map((s) => ({
      id: s.path || "overview",
      label: s.label === "Incubation centre" ? "Messages" : s.label,
      badge: s.badge?.(business),
    })),
    { id: "manage", label: "Manage", badge: null },
  ];
  const Panel_ = PANELS[tab] ?? BusinessOverview;
  return (
    <BusinessContext.Provider
      value={{
        business,
        side: "admin",
        sectionLink: (section) => `/admin/msme/businesses/${id}?tab=${section || "overview"}`,
        refresh: () => queryClient.invalidateQueries({ queryKey: ["admin", "business", id] }),
        setBusiness: (b: BusinessView) => queryClient.setQueryData(["admin", "business", id], { business: b }),
      }}
    >
      <div className="space-y-5">
        <Link
          to="/admin/msme?tab=partners"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft size={16} /> Partners
        </Link>
        {!business.ownerJoined && <PendingInvite business={business} />}
        <nav className="flex gap-1 overflow-x-auto rounded-xl border bg-card p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setParams({ tab: t.id }, { replace: true })}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold",
                tab === t.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {t.label}
              {t.badge ? (
                <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-bold text-amber-950">{t.badge}</span>
              ) : null}
            </button>
          ))}
        </nav>
        <Panel_ />
      </div>
    </BusinessContext.Provider>
  );
}

// The owner hasn't set up their account yet: send the invitation again from here (or share the link yourself).
function PendingInvite({ business }: { business: BusinessView }) {
  const [link, setLink] = useState<{ url: string; emailSent: boolean | null } | null>(null);
  const resend = useMutation({
    mutationFn: () => msmeAPI.act(business.applicationId!, { action: "resend_invite" }),
    onSuccess: ({ application, inviteLink }) => {
      if (inviteLink) setLink({ url: inviteLink, emailSent: application.inviteEmailSent });
      toast({
        title: application.inviteEmailSent ? "Invitation sent again" : "New link created",
        description: application.inviteEmailSent ? undefined : "Email isn't working, so share the link yourself.",
      });
    },
    onError: (error) => toast({ title: "Could not send", description: errorMessage(error), variant: "destructive" }),
  });
  return (
    <div className="space-y-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
      <p>{business.contactName} hasn't set up their business account yet.</p>
      {business.applicationId && (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 bg-white"
            disabled={resend.isPending}
            onClick={() => resend.mutate()}
          >
            <Send size={14} /> {resend.isPending ? "Sending…" : "Send the invitation again"}
          </Button>
          <Button size="sm" variant="ghost" asChild>
            <Link to={`/admin/msme/requests/${business.applicationId}`}>Open the original request</Link>
          </Button>
        </div>
      )}
      {link && <InviteLinkBox link={link.url} emailSent={link.emailSent} />}
    </div>
  );
}
