import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, formatDate } from "@/lib/format";
import { startupsAPI } from "../../api";
import { useStartup } from "../context";
import { Panel, SectionHeader } from "./common";

// For the founder: asking the incubation centre to discontinue the startup (the admin approves).
export function SettingsSection() {
  const { ref, startup, setStartup, role } = useStartup();
  const [reason, setReason] = useState("");
  const request = useMutation({
    mutationFn: () => startupsAPI.requestDiscontinue(ref, reason),
    onSuccess: ({ startup: s }) => setStartup(s),
  });
  const cancel = useMutation({
    mutationFn: () => startupsAPI.cancelDiscontinue(ref),
    onSuccess: ({ startup: s }) => setStartup(s),
  });

  // Opened by URL by someone else on the team: only the founder decides these.
  if (role !== "founder") {
    return <p className="py-10 text-center text-muted-foreground">Only the founder can change these settings.</p>;
  }

  return (
    <div className="space-y-6">
      <SectionHeader title="Settings" />
      <Panel className="border-rose-200 dark:border-rose-900">
        <h2 className="flex items-center gap-2 font-bold text-rose-700 dark:text-rose-300">
          <AlertTriangle size={18} /> Discontinue {startup.name}
        </h2>
        {startup.status === "discontinued" ? (
          <p className="mt-2 text-sm text-muted-foreground">This startup has been discontinued.</p>
        ) : startup.discontinueRequest ? (
          <div className="mt-3 space-y-3 text-sm">
            <p>
              You asked the incubation centre to discontinue this startup on{" "}
              {formatDate(startup.discontinueRequest.requestedAt)}. They will review it.
            </p>
            <p className="rounded-lg bg-muted p-3 italic">“{startup.discontinueRequest.reason}”</p>
            <Button variant="outline" onClick={() => cancel.mutate()} disabled={cancel.isPending}>
              Cancel the request
            </Button>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <p className="text-sm text-muted-foreground">
              If you are stopping work on this startup, ask the incubation centre to discontinue it. Once they approve,
              it leaves the feed and the dashboard becomes read-only.
            </p>
            <Textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Tell the incubation centre why…"
            />
            {reason.trim().length < 10 && (
              <p className="text-xs text-muted-foreground">Write at least a sentence (10 characters) to send it.</p>
            )}
            {request.isError && <p className="text-sm text-destructive">{errorMessage(request.error)}</p>}
            <Button
              variant="destructive"
              onClick={() => request.mutate()}
              disabled={reason.trim().length < 10 || request.isPending}
            >
              {request.isPending && <Loader2 className="animate-spin" size={16} />} Send request
            </Button>
          </div>
        )}
      </Panel>
    </div>
  );
}
