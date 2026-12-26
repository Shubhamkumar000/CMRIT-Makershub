import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RoleTag } from "@/features/meetings/components/MeetingNotes";
import { errorMessage, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { startupsAPI } from "../../api";
import { useStartup } from "../context";
import { Loading, SectionHeader } from "./common";

// The thread between the startup's team and the incubation centre. New messages arrive with a notification; the
// open thread checks for new ones every 20 seconds.
export function MessagesSection() {
  const { ref, role, startup, refresh } = useStartup();
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  const mySide = role === "admin" ? "admin" : "startup";
  const thread = useQuery({
    queryKey: ["messages", ref],
    queryFn: () => startupsAPI.messages(ref),
    refetchInterval: 20_000,
  });
  const count = thread.data?.messages.length ?? 0;

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
    if (count > 0) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  const send = useMutation({
    mutationFn: () => startupsAPI.sendMessage(ref, body.trim()),
    onSuccess: () => {
      setBody("");
      void queryClient.invalidateQueries({ queryKey: ["messages", ref] });
    },
  });

  return (
    <div>
      <SectionHeader
        title={role === "admin" ? `Messages with ${startup.name}` : "Incubation centre"}
        description={
          role === "admin"
            ? "Notes and messages with the team."
            : "Ask for help, share news, or reply to the incubation centre."
        }
      />
      <div className="flex h-[calc(100dvh-15rem)] min-h-[420px] flex-col overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="flex-1 space-y-3 overflow-y-auto bg-muted/30 p-4 sm:p-6">
          {thread.isLoading ? (
            <Loading />
          ) : count === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">No messages yet. Say hello!</p>
          ) : (
            thread.data!.messages.map((m) => {
              const mine = m.side === mySide;
              return (
                <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm sm:max-w-[70%]",
                      mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-card",
                    )}
                  >
                    {!mine && (
                      <div className="mb-1 flex items-center gap-1.5">
                        <RoleTag role={m.author.role} />
                        <span className="text-xs font-semibold">{m.author.name}</span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap text-sm">{m.body}</p>
                    <p
                      className={cn(
                        "mt-1 text-right text-[10px]",
                        mine ? "text-primary-foreground/70" : "text-muted-foreground",
                      )}
                    >
                      {mine && m.side === "startup" && role !== "admin" ? `${m.author.name} · ` : ""}
                      {formatDateTime(m.createdAt)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottom} />
        </div>
        <div className="border-t p-3">
          <div className="flex items-end gap-2">
            <Textarea
              rows={2}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write a message…"
              className="min-h-[44px] resize-none"
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && body.trim()) send.mutate();
              }}
            />
            <Button
              onClick={() => send.mutate()}
              disabled={!body.trim() || send.isPending}
              size="icon"
              className="h-11 w-11 shrink-0"
              aria-label="Send"
            >
              {send.isPending ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}
            </Button>
          </div>
          {send.isError && <p className="mt-1 text-xs text-destructive">{errorMessage(send.error)}</p>}
        </div>
      </div>
    </div>
  );
}
