import { useQuery } from "@tanstack/react-query";
import { CalendarClock, Loader2 } from "lucide-react";
import { useParams } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { errorMessage } from "@/lib/format";
import { meetingsAPI } from "../api";
import { MeetingDetails } from "../components/MeetingDetails";

// /meetings/:id: a meeting for any of its participants (and the admin).
export default function MeetingPage() {
  const { id = "" } = useParams();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["meeting", id],
    queryFn: () => meetingsAPI.get(id),
  });
  return (
    <div className="min-h-screen bg-muted/30">
      <PageHeader title={data?.meeting.title ?? "Meeting"} icon={CalendarClock} />
      <main className="mx-auto max-w-6xl px-4 py-6">
        {isLoading ? (
          <Loader2 className="mx-auto mt-10 animate-spin text-primary" />
        ) : isError ? (
          <p className="text-destructive">{errorMessage(error)}</p>
        ) : data ? (
          <MeetingDetails meeting={data.meeting} />
        ) : null}
      </main>
    </div>
  );
}
