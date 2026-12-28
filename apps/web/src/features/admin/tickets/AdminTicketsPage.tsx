import type { TicketStatus } from "@makershub/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, MessageSquare, Search, Wrench } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { ticketsAPI } from "@/features/tickets/api";
import { PRIORITY_STYLES, TICKET_STATUS_STYLES, whereOf } from "@/features/tickets/status";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

type Filter = TicketStatus | "active" | "all";
const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "active", label: "Needs action" },
  { id: "open", label: "Open" },
  { id: "in-progress", label: "In progress" },
  { id: "resolved", label: "Resolved" },
  { id: "closed", label: "Closed" },
  { id: "all", label: "All" },
];

export default function AdminTicketsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const filter = (FILTERS.find((f) => f.id === params.get("status"))?.id ?? "active") as Filter;
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebouncedValue(search.trim(), 300);

  const query = { status: filter === "all" ? undefined : filter, q: q || undefined, page };
  const tickets = useQuery({
    queryKey: ["admin", "tickets", query],
    queryFn: () => ticketsAPI.listAll(query),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const data = tickets.data;
  const counts = data?.statusCounts ?? {};
  const countOf = (id: Filter) =>
    id === "all"
      ? Object.values(counts).reduce((sum, n) => sum + (n ?? 0), 0)
      : id === "active"
        ? (counts.open ?? 0) + (counts["in-progress"] ?? 0)
        : (counts[id] ?? 0);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
          <Wrench /> Tickets
        </h1>
        <p className="text-sm text-muted-foreground">
          Issues reported by members. Resolved tickets close on their own after 7 days.
        </p>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => {
                setParams({ status: id }, { replace: true });
                setPage(1);
              }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                filter === id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:border-primary/40",
              )}
            >
              {label} <span className="opacity-70">{countOf(id)}</span>
            </button>
          ))}
        </div>
        <div className="relative lg:w-80">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Ticket no., title, item, reporter"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            aria-label="Search tickets"
          />
        </div>
      </div>

      {/* Phones: one tappable card per ticket. */}
      <div className="space-y-2 md:hidden">
        {tickets.isLoading ? (
          <p className="py-10 text-center text-muted-foreground">Loading...</p>
        ) : !data || data.tickets.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-card py-10 text-center text-muted-foreground">
            No tickets here.
          </p>
        ) : (
          data.tickets.map((ticket) => (
            <Link
              key={ticket.id}
              to={`/admin/tickets/${ticket.id}`}
              className="block rounded-xl border border-border bg-card p-3 active:bg-muted/50"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{ticket.reference}</p>
                  <p className="font-medium text-foreground">{ticket.title}</p>
                  <p className="text-xs text-muted-foreground">{whereOf(ticket)}</p>
                  {ticket.priority && PRIORITY_STYLES[ticket.priority] && (
                    <Badge variant="outline" className={`mt-1 ${PRIORITY_STYLES[ticket.priority]!.className}`}>
                      {PRIORITY_STYLES[ticket.priority]!.label}: bookings at risk
                    </Badge>
                  )}
                </div>
                <Badge variant="outline" className={TICKET_STATUS_STYLES[ticket.status].className}>
                  {TICKET_STATUS_STYLES[ticket.status].label}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {ticket.reporter.name} · {timeAgo(ticket.updatedAt)}
                {ticket.assignedTo ? ` · ${ticket.assignedTo}` : ""}
                {ticket.commentCount > 0 ? ` · ${ticket.commentCount} replies` : ""}
              </p>
            </Link>
          ))
        )}
      </div>

      <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ticket</TableHead>
              <TableHead>Reporter</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Assigned to</TableHead>
              <TableHead>Updated</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tickets.isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                  Loading...
                </TableCell>
              </TableRow>
            ) : !data || data.tickets.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                  No tickets here.
                </TableCell>
              </TableRow>
            ) : (
              data.tickets.map((ticket) => (
                <TableRow
                  key={ticket.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/admin/tickets/${ticket.id}`)}
                >
                  <TableCell>
                    <div className="text-xs text-muted-foreground">{ticket.reference}</div>
                    <div className="font-medium text-foreground">{ticket.title}</div>
                    <div className="text-xs text-muted-foreground">{whereOf(ticket)}</div>
                    {ticket.priority && PRIORITY_STYLES[ticket.priority] && (
                      <Badge variant="outline" className={`mt-1 ${PRIORITY_STYLES[ticket.priority]!.className}`}>
                        {PRIORITY_STYLES[ticket.priority]!.label}: bookings at risk
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{ticket.reporter.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={TICKET_STATUS_STYLES[ticket.status].className}>
                      {TICKET_STATUS_STYLES[ticket.status].label}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm">
                    {ticket.assignedTo || <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {timeAgo(ticket.updatedAt)}
                    {ticket.commentCount > 0 && (
                      <span className="ml-2 inline-flex items-center gap-1">
                        <MessageSquare size={12} /> {ticket.commentCount}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {data && data.total > data.pageSize && (
        <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
          <Button
            variant="outline"
            size="icon"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft size={16} />
          </Button>
          <span>
            Page {page} of {pages}
          </span>
          <Button
            variant="outline"
            size="icon"
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
            aria-label="Next page"
          >
            <ChevronRight size={16} />
          </Button>
        </div>
      )}
    </div>
  );
}
