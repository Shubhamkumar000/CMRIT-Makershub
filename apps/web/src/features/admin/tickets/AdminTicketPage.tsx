import {
  FAULT_TYPE_INFO,
  FAULT_TYPES,
  SEVERITIES,
  SEVERITY_LABELS,
  TICKET_STATUSES,
  type FaultType,
  type Severity,
  type TicketStatus,
  type TicketView,
} from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { TicketRecommendations } from "@/features/recommendations/components/TicketRecommendations";
import { ticketsAPI } from "@/features/tickets/api";
import { TicketDetails, TicketThread } from "@/features/tickets/components/TicketThread";
import { TICKET_STATUS_STYLES, whereOf } from "@/features/tickets/status";
import { errorMessage } from "@/lib/format";

function ManageCard({ ticket }: { ticket: TicketView }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [status, setStatus] = useState<TicketStatus>(ticket.status);
  const [assignedTo, setAssignedTo] = useState(ticket.assignedTo);
  const [faultType, setFaultType] = useState<FaultType>(ticket.faultType);
  const [severity, setSeverity] = useState<Severity>(ticket.severity);
  useEffect(() => {
    setStatus(ticket.status);
    setAssignedTo(ticket.assignedTo);
    setFaultType(ticket.faultType);
    setSeverity(ticket.severity);
  }, [ticket.status, ticket.assignedTo, ticket.faultType, ticket.severity]);

  const save = useMutation({
    // Replies to the reporter go in the conversation; this saves the status and the assignee.
    mutationFn: () => ticketsAPI.update(ticket.id, { status, assignedTo, faultType, severity }),
    onSuccess: (data) => {
      queryClient.setQueryData(["tickets", ticket.id], data);
      void queryClient.invalidateQueries({ queryKey: ["admin", "tickets"] });
      void queryClient.invalidateQueries({ queryKey: ["recommendations"] });
      toast({
        title: "Ticket updated",
        description: status !== ticket.status ? "The reporter has been notified." : undefined,
      });
    },
    onError: (error) => toast({ title: "Could not update", description: errorMessage(error), variant: "destructive" }),
  });
  const remove = useMutation({
    mutationFn: () => ticketsAPI.remove(ticket.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "tickets"] });
      navigate("/admin/tickets");
    },
    onError: (error) => toast({ title: "Could not delete", description: errorMessage(error), variant: "destructive" }),
  });
  const changed =
    status !== ticket.status ||
    assignedTo !== ticket.assignedTo ||
    faultType !== ticket.faultType ||
    severity !== ticket.severity;

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <h2 className="font-semibold text-foreground">Manage</h2>
      <div>
        <Label>Status</Label>
        <Select value={status} onValueChange={(v) => setStatus(v as TicketStatus)}>
          <SelectTrigger className="mt-1.5">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TICKET_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {TICKET_STATUS_STYLES[s].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label>Kind of fault</Label>
          <Select value={faultType} onValueChange={(v) => setFaultType(v as FaultType)}>
            <SelectTrigger className="mt-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FAULT_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {FAULT_TYPE_INFO[t].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>How bad</Label>
          <Select value={severity} onValueChange={(v) => setSeverity(v as Severity)}>
            <SelectTrigger className="mt-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SEVERITIES.map((s) => (
                <SelectItem key={s} value={s}>
                  {SEVERITY_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div>
        <Label htmlFor="assignee">Assigned to</Label>
        <Input
          id="assignee"
          className="mt-1.5"
          placeholder="e.g. Ramesh (lab assistant)"
          value={assignedTo}
          maxLength={120}
          onChange={(e) => setAssignedTo(e.target.value)}
        />
      </div>
      <div className="text-xs text-muted-foreground">
        Priority: <span className="font-medium capitalize text-foreground">{ticket.priority ?? "not set"}</span> (set
        automatically from the bookings this fault puts at risk)
      </div>
      <Button className="w-full" disabled={!changed || save.isPending} onClick={() => save.mutate()}>
        {save.isPending ? "Saving..." : "Save changes"}
      </Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="ghost" size="sm" className="w-full gap-1.5 text-destructive hover:text-destructive">
            <Trash2 size={14} /> Delete ticket
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {ticket.reference}?</AlertDialogTitle>
            <AlertDialogDescription>
              Only for spam or duplicates. To finish a real issue, set it to Resolved or Closed instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => remove.mutate()}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function AdminTicketPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const ticket = useQuery({ queryKey: ["tickets", id], queryFn: () => ticketsAPI.get(id), refetchInterval: 60_000 });
  const reply = useMutation({
    mutationFn: (body: string) => ticketsAPI.comment(id, body),
    onSuccess: (data) => queryClient.setQueryData(["tickets", id], data),
    onError: (error) => toast({ title: "Could not send", description: errorMessage(error), variant: "destructive" }),
  });
  const view = ticket.data?.ticket;

  return (
    <div className="space-y-5">
      <Link
        to="/admin/tickets"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={14} /> All tickets
      </Link>
      {ticket.isError ? (
        <p className="py-16 text-center text-muted-foreground">Ticket not found.</p>
      ) : !view ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm text-muted-foreground">{view.reference}</p>
              <h1 className="text-2xl font-bold text-foreground">{view.title}</h1>
              <p className="text-sm text-muted-foreground">
                {whereOf(view)} · {view.reporter.name} ({view.reporter.email})
              </p>
            </div>
            <Badge variant="outline" className={TICKET_STATUS_STYLES[view.status].className}>
              {TICKET_STATUS_STYLES[view.status].label}
            </Badge>
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px]">
            <div className="space-y-4">
              <TicketRecommendations ticket={view} />
              <TicketDetails ticket={view} />
              <TicketThread
                ticket={view}
                viewer="admin"
                onReply={(body) => reply.mutateAsync(body)}
                replying={reply.isPending}
              />
            </div>
            <div className="space-y-4">
              <ManageCard ticket={view} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
