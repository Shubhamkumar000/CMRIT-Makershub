import { MEMBER_ROLE_LABELS, type MyInviteView } from "@makershub/shared";
import { useQuery } from "@tanstack/react-query";
import { Loader2, PartyPopper } from "lucide-react";
import { useState } from "react";
import { useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { isAdminUser } from "@/features/auth/user-helpers";
import { errorMessage } from "@/lib/format";
import { imageUrl } from "@/lib/media";
import { startupsAPI } from "../api";
import { useInviteResponse } from "../hooks";

const DISMISSED_KEY = "mh.dismissed-invites";

export function InviteCard({
  invite,
  onRespond,
  pending,
}: {
  invite: MyInviteView;
  onRespond: (accept: boolean) => void;
  pending: boolean;
}) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border bg-card p-4">
      {invite.startup.logo ? (
        <img src={imageUrl(invite.startup.logo, 112)} alt="" className="h-14 w-14 rounded-2xl border object-cover" />
      ) : (
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-xl font-extrabold text-primary">
          {invite.startup.name.slice(0, 1)}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="font-bold">{invite.startup.name}</p>
        <p className="text-sm text-muted-foreground">
          {invite.invitedBy} invited you as {invite.title || MEMBER_ROLE_LABELS[invite.role].toLowerCase()}
        </p>
      </div>
      <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
        <Button size="sm" onClick={() => onRespond(true)} disabled={pending}>
          Accept
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onRespond(false)} disabled={pending}>
          Decline
        </Button>
      </div>
    </div>
  );
}

// After logging in, someone invited to a startup's team is asked straight away whether to join.
export function PendingInvitesPrompt() {
  const { user } = useAuth();
  const location = useLocation();
  const eligible = Boolean(user && !isAdminUser(user) && user.profileComplete) && location.pathname !== "/invites";
  const { data } = useQuery({
    queryKey: ["invites"],
    queryFn: startupsAPI.invites,
    enabled: eligible,
    staleTime: 60_000,
  });
  const [dismissed, setDismissed] = useState<string[]>(() => JSON.parse(sessionStorage.getItem(DISMISSED_KEY) ?? "[]"));
  const respond = useInviteResponse();
  const invite = (data?.invites ?? []).find((i) => !dismissed.includes(i.id));
  if (!eligible || !invite) return null;

  const dismiss = () => {
    const next = [...dismissed, invite.id];
    setDismissed(next);
    sessionStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
  };

  return (
    <Dialog open onOpenChange={(open) => !open && dismiss()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="items-center text-center">
          <PartyPopper className="text-primary" size={40} />
          <DialogTitle className="text-xl">Join {invite.startup.name}?</DialogTitle>
          <DialogDescription>
            {invite.invitedBy} invited you to the team as{" "}
            {invite.title || MEMBER_ROLE_LABELS[invite.role].toLowerCase()}. You'll get the startup dashboard in your
            account.
          </DialogDescription>
        </DialogHeader>
        {invite.startup.tagline && (
          <p className="rounded-xl bg-muted px-4 py-3 text-center text-sm">{invite.startup.tagline}</p>
        )}
        {respond.isError && <p className="text-center text-sm text-destructive">{errorMessage(respond.error)}</p>}
        <DialogFooter className="gap-2 sm:justify-center">
          <Button
            variant="ghost"
            onClick={() => respond.mutate({ invite, accept: false })}
            disabled={respond.isPending}
          >
            Decline
          </Button>
          <Button variant="outline" onClick={dismiss}>
            Later
          </Button>
          <Button autoFocus onClick={() => respond.mutate({ invite, accept: true })} disabled={respond.isPending}>
            {respond.isPending && <Loader2 className="animate-spin" size={16} />} Accept invite
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
