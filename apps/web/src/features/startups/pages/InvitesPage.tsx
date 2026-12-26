import { useQuery } from "@tanstack/react-query";
import { MailOpen } from "lucide-react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Loading } from "../dashboard/sections/common";
import { errorMessage } from "@/lib/format";
import { startupsAPI } from "../api";
import { InviteCard } from "../components/PendingInvitesPrompt";
import { useInviteResponse } from "../hooks";

// /invites: team invites addressed to the signed-in account's email (the invite email links here).
export default function InvitesPage() {
  const { data, isLoading } = useQuery({ queryKey: ["invites"], queryFn: startupsAPI.invites });
  const respond = useInviteResponse();
  const invites = data?.invites ?? [];
  return (
    <div className="min-h-screen bg-muted/30">
      <PageHeader title="Team invites" icon={MailOpen} backTo="/dashboard" width="narrow" />
      <main className="mx-auto max-w-2xl space-y-3 px-4 py-8">
        {isLoading ? (
          <Loading />
        ) : invites.length === 0 ? (
          <div className="rounded-2xl border bg-card p-10 text-center">
            <p className="font-semibold">No invites waiting</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Invites are sent to an email address. Make sure you are logged in with the email you were invited at.
            </p>
            <Button asChild className="mt-5" variant="outline">
              <Link to="/dashboard">Go to my dashboard</Link>
            </Button>
          </div>
        ) : (
          invites.map((invite) => (
            <InviteCard
              key={invite.id}
              invite={invite}
              pending={respond.isPending}
              onRespond={(accept) => respond.mutate({ invite, accept })}
            />
          ))
        )}
        {respond.isError && <p className="text-sm text-destructive">{errorMessage(respond.error)}</p>}
      </main>
    </div>
  );
}
