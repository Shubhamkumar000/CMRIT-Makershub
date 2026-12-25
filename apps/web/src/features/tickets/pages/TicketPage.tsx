import { reopenTicketSchema } from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw, Wrench } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { errorMessage, formatDateTime } from "@/lib/format";
import { ticketsAPI } from "../api";
import { TicketDetails, TicketThread } from "../components/TicketThread";
import { TICKET_STATUS_STYLES, whereOf } from "../status";

// A member's own ticket: details, updates, replies and reopening.
export default function TicketPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reason, setReason] = useState("");
  const ticket = useQuery({ queryKey: ["tickets", id], queryFn: () => ticketsAPI.get(id), refetchInterval: 60_000 });

  const onUpdated = (data: Awaited<ReturnType<typeof ticketsAPI.get>>) => {
    queryClient.setQueryData(["tickets", id], data);
    void queryClient.invalidateQueries({ queryKey: ["tickets", "mine"] });
  };
  const reply = useMutation({
    mutationFn: (body: string) => ticketsAPI.comment(id, body),
    onSuccess: onUpdated,
    onError: (error) => toast({ title: "Could not send", description: errorMessage(error), variant: "destructive" }),
  });
  const reopen = useMutation({
    mutationFn: () => ticketsAPI.reopen(id, reason),
    onSuccess: (data) => {
      onUpdated(data);
      setReopenOpen(false);
      setReason("");
      toast({ title: "Ticket reopened" });
    },
    onError: (error) => toast({ title: "Could not reopen", description: errorMessage(error), variant: "destructive" }),
  });

  const view = ticket.data?.ticket;
  const reasonError = reason && !reopenTicketSchema.safeParse({ reason }).success;

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title={view ? `${view.reference}: ${view.title}` : "Ticket"}
        subtitle={view ? whereOf(view) : undefined}
        icon={Wrench}
        backTo="/dashboard?tab=tickets"
        width="narrow"
      />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-8">
        {ticket.isError ? (
          <p className="py-16 text-center text-muted-foreground">Ticket not found.</p>
        ) : !view ? (
          <Skeleton className="h-64 rounded-2xl" />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Badge variant="outline" className={TICKET_STATUS_STYLES[view.status].className}>
                {TICKET_STATUS_STYLES[view.status].label}
              </Badge>
              {view.assignedTo && <span className="text-sm text-muted-foreground">Handled by {view.assignedTo}</span>}
            </div>
            {view.canReopen && view.reopenableUntil && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-900">
                <span>Marked resolved. Not fixed? You can reopen it until {formatDateTime(view.reopenableUntil)}.</span>
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setReopenOpen(true)}>
                  <RotateCcw size={14} /> Reopen
                </Button>
              </div>
            )}
            <TicketDetails ticket={view} />
            <TicketThread
              ticket={view}
              viewer="member"
              onReply={(body) => reply.mutateAsync(body)}
              replying={reply.isPending}
            />
          </>
        )}
      </main>

      <Dialog open={reopenOpen} onOpenChange={setReopenOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reopen the ticket</DialogTitle>
            <DialogDescription>Tell the team what is still wrong.</DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Still flickering after an hour"
          />
          {reasonError && <p className="text-sm text-destructive">Say why the issue is not fixed</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReopenOpen(false)}>
              Cancel
            </Button>
            <Button disabled={reason.trim().length < 3 || reopen.isPending} onClick={() => reopen.mutate()}>
              {reopen.isPending ? "Reopening..." : "Reopen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
