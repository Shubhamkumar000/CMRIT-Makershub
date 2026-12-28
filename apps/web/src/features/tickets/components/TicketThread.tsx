import type { TicketComment, TicketHistoryEntry, TicketStatus, TicketView } from "@makershub/shared";
import { Loader2, Send } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TICKET_STATUS_STYLES } from "../status";

const statusLabel = (status: string | null) =>
  status && status in TICKET_STATUS_STYLES ? TICKET_STATUS_STYLES[status as TicketStatus].label : (status ?? "");

function describeHistory(entry: TicketHistoryEntry) {
  switch (entry.action) {
    case "created":
      return `${entry.by.name} raised the ticket`;
    case "status":
      return `${entry.by.name} changed the status from ${statusLabel(entry.from)} to ${statusLabel(entry.to)}`;
    case "assigned":
      return entry.to ? `${entry.by.name} assigned it to ${entry.to}` : `${entry.by.name} removed the assignee`;
    case "reopened":
      return `${entry.by.name} reopened the ticket`;
    case "auto-closed":
      return "Closed automatically, 7 days after it was resolved";
  }
}

type Entry =
  { kind: "comment"; at: string; comment: TicketComment } | { kind: "event"; at: string; event: TicketHistoryEntry };

export function TicketDetails({ ticket }: { ticket: TicketView }) {
  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <p className="whitespace-pre-wrap text-sm text-foreground">{ticket.description}</p>
      {ticket.photos.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {ticket.photos.map((url) => (
            <a
              key={url}
              href={url}
              target="_blank"
              rel="noreferrer"
              className="block h-28 w-28 overflow-hidden rounded-lg border border-border"
            >
              <img src={url} alt="Attached to the ticket" className="h-full w-full object-cover" />
            </a>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Raised by {ticket.reporter.name} · {formatDateTime(ticket.createdAt)}
      </p>
    </div>
  );
}

// The conversation and the status changes, oldest first, with a reply box.
export function TicketThread({
  ticket,
  viewer,
  onReply,
  replying,
}: {
  ticket: TicketView;
  viewer: "member" | "admin";
  onReply: (body: string) => Promise<unknown>;
  replying: boolean;
}) {
  const [body, setBody] = useState("");
  const entries: Entry[] = [
    ...ticket.comments.map((comment) => ({ kind: "comment" as const, at: comment.createdAt, comment })),
    ...ticket.history
      .filter((e) => e.action !== "created")
      .map((event) => ({ kind: "event" as const, at: event.at, event })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  const send = async () => {
    const text = body.trim();
    if (!text) return;
    try {
      await onReply(text);
      setBody("");
    } catch {
      // The caller shows the error; keep the text so it can be sent again.
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <h2 className="font-semibold text-foreground">Updates</h2>
      {entries.length === 0 && <p className="text-sm text-muted-foreground">No updates yet.</p>}
      <ol className="space-y-3">
        {entries.map((entry, index) =>
          entry.kind === "event" ? (
            <li key={`e${index}`} className="text-center text-xs text-muted-foreground">
              {describeHistory(entry.event)} · {timeAgo(entry.at)}
            </li>
          ) : (
            <li
              key={entry.comment.id}
              className={cn("flex", entry.comment.author.role === viewer ? "justify-end" : "justify-start")}
            >
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm",
                  entry.comment.author.role === viewer
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-foreground",
                )}
              >
                <p className="text-xs font-semibold opacity-80">
                  {entry.comment.author.role === "admin"
                    ? `${entry.comment.author.name} (MakerSpace team)`
                    : entry.comment.author.name}
                </p>
                <p className="mt-0.5 whitespace-pre-wrap">{entry.comment.body}</p>
                <p className="mt-1 text-[11px] opacity-70" title={formatDateTime(entry.comment.createdAt)}>
                  {timeAgo(entry.comment.createdAt)}
                </p>
              </div>
            </li>
          ),
        )}
      </ol>
      {ticket.canComment ? (
        <div className="space-y-2 border-t border-border pt-4">
          <Textarea
            placeholder={viewer === "admin" ? "Reply to the reporter..." : "Add details or ask a question..."}
            value={body}
            maxLength={2000}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
            }}
          />
          <div className="flex justify-end">
            <Button size="sm" className="gap-1.5" disabled={!body.trim() || replying} onClick={() => void send()}>
              {replying ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send
            </Button>
          </div>
        </div>
      ) : (
        <p className="border-t border-border pt-4 text-sm text-muted-foreground">
          This ticket is closed. If the problem is back, please raise a new ticket.
        </p>
      )}
    </div>
  );
}
