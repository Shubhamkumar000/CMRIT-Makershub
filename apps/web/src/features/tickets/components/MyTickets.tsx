import { useQuery } from "@tanstack/react-query";
import { MessageSquare, Plus, Wrench } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { timeAgo } from "@/lib/format";
import { ticketsAPI } from "../api";
import { TICKET_STATUS_STYLES, whereOf } from "../status";

export function MyTickets() {
  const navigate = useNavigate();
  const tickets = useQuery({ queryKey: ["tickets", "mine"], queryFn: ticketsAPI.mine });

  if (tickets.isLoading)
    return (
      <div className="space-y-3">
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
    );
  const list = tickets.data?.tickets ?? [];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-foreground">Your tickets</h2>
        <Button size="sm" className="gap-1.5" onClick={() => navigate("/report")}>
          <Plus size={14} /> Report an issue
        </Button>
      </div>
      {list.length === 0 ? (
        <div className="py-16 text-center text-muted-foreground">
          <Wrench size={48} className="mx-auto mb-4 opacity-30" />
          <p className="text-lg font-medium">No tickets yet</p>
          <p className="text-sm">Something broken in the MakerSpace? Report it and track the fix here.</p>
        </div>
      ) : (
        list.map((ticket) => {
          const status = TICKET_STATUS_STYLES[ticket.status];
          return (
            <button
              key={ticket.id}
              onClick={() => navigate(`/tickets/${ticket.id}`)}
              className="block w-full rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-primary/40"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{ticket.reference}</p>
                  <h3 className="font-semibold text-foreground">{ticket.title}</h3>
                  <p className="text-sm text-muted-foreground">{whereOf(ticket)}</p>
                </div>
                <Badge variant="outline" className={status.className}>
                  {status.label}
                </Badge>
              </div>
              <p className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                <span>Updated {timeAgo(ticket.updatedAt)}</span>
                {ticket.commentCount > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare size={12} /> {ticket.commentCount}
                  </span>
                )}
              </p>
            </button>
          );
        })
      )}
    </div>
  );
}
