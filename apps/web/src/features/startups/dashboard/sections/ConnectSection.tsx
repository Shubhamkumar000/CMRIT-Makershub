import type { ConnectStatus } from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Building2, Check, Mail, MapPin, Phone, UserPlus, GraduationCap } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { errorMessage, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { startupsAPI } from "../../api";
import { can, useStartup } from "../context";
import { Empty, Loading, SectionHeader } from "./common";

const FILTERS: { value: ConnectStatus | "all"; label: string }[] = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "archived", label: "Archived" },
  { value: "all", label: "All" },
];

// Messages people sent from the public feed. The team contacts them outside the platform.
export function ConnectSection() {
  const { ref, role, refresh } = useStartup();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<ConnectStatus | "all">("new");
  const { data, isLoading } = useQuery({ queryKey: ["connect", ref], queryFn: () => startupsAPI.connectRequests(ref) });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ConnectStatus }) =>
      startupsAPI.setConnectStatus(ref, id, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["connect", ref] });
      refresh();
    },
    onError: (error) => toast({ title: "Could not update", description: errorMessage(error), variant: "destructive" }),
  });
  const requests = (data?.requests ?? []).filter((r) => filter === "all" || r.status === filter);
  // The admin can mark them too (the startups the admin listed may have no team on the platform).
  const editable = can(role).isTeam || role === "admin";

  return (
    <div>
      <SectionHeader
        title="From the feed"
        description={
          role === "admin"
            ? "People who saw this startup on the feed and wrote to the founders. The team sees these too; mark them once someone has replied."
            : "People who saw your startup on the feed and wrote to you. Reach out to them by phone or email."
        }
      />
      <div className="mb-4 flex gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm font-semibold",
              filter === f.value
                ? "bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:bg-muted",
            )}
          >
            {f.label}
            {f.value === "new" && (data?.requests.filter((r) => r.status === "new").length ?? 0) > 0 && (
              <span className="ml-1.5">{data!.requests.filter((r) => r.status === "new").length}</span>
            )}
          </button>
        ))}
      </div>
      {isLoading ? (
        <Loading />
      ) : requests.length === 0 ? (
        <Empty>{filter === "new" ? "No new messages." : "Nothing here."}</Empty>
      ) : (
        <div className="space-y-4">
          {requests.map((r) => (
            <article
              key={r.id}
              className={cn("rounded-2xl border bg-card p-5 shadow-sm", r.status === "new" && "border-primary/30")}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-bold">{r.contact.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {r.contact.designation}, {r.contact.institution}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">{timeAgo(r.createdAt)}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {r.wantsToJoin && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-800">
                    <UserPlus size={12} /> Wants to join
                  </span>
                )}
                {r.wantsToMentor && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-bold text-violet-800">
                    <GraduationCap size={12} /> Wants to mentor
                  </span>
                )}
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm">{r.message}</p>
              <div className="mt-4 grid grid-cols-1 gap-2 rounded-xl bg-muted/50 p-3 text-sm sm:grid-cols-2">
                <a href={`tel:${r.contact.phone}`} className="flex items-center gap-2 hover:text-primary">
                  <Phone size={14} /> {r.contact.phone}
                </a>
                <a href={`mailto:${r.contact.email}`} className="flex items-center gap-2 truncate hover:text-primary">
                  <Mail size={14} /> {r.contact.email}
                </a>
                <span className="flex items-center gap-2">
                  <Building2 size={14} /> {r.contact.institution}
                </span>
                <span className="flex items-center gap-2">
                  <MapPin size={14} /> {r.contact.place}
                </span>
              </div>
              {editable && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {r.status !== "contacted" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setStatus.mutate({ id: r.id, status: "contacted" })}
                    >
                      <Check size={14} /> Mark contacted
                    </Button>
                  )}
                  {r.status !== "archived" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setStatus.mutate({ id: r.id, status: "archived" })}
                    >
                      <Archive size={14} /> Archive
                    </Button>
                  )}
                  {r.status !== "new" && (
                    <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ id: r.id, status: "new" })}>
                      Mark as new
                    </Button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
