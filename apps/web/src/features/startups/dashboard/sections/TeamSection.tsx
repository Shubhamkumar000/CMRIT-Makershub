import { MEMBER_ROLE_LABELS, type MemberView } from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, LogOut, Mail, Send, UserMinus, X } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { errorMessage, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { startupsAPI } from "../../api";
import { can, useStartup } from "../context";
import { Loading, Panel, SectionHeader } from "./common";

const ROLE_STYLE: Record<string, string> = {
  founder: "bg-primary/10 text-primary",
  cofounder: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  member: "bg-muted text-muted-foreground",
};

function Avatar({ name }: { name: string }) {
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-cyan-500 font-bold text-white">
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}

export function TeamSection() {
  const { ref, role, startup } = useStartup();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const rights = can(role);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"founder" | "cofounder" | "member">(
    rights.isAdmin && !startup.hasFounderAccount ? "founder" : "cofounder",
  );
  const [title, setTitle] = useState("");
  const team = useQuery({ queryKey: ["team", ref], queryFn: () => startupsAPI.team(ref) });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["team", ref] });

  const invite = useMutation({
    mutationFn: () => startupsAPI.invite(ref, { email, role: inviteRole, title }),
    onSuccess: () => {
      setEmail("");
      setTitle("");
      void refresh();
    },
  });
  const revoke = useMutation({ mutationFn: (id: string) => startupsAPI.revokeInvite(ref, id), onSuccess: refresh });
  const remove = useMutation({
    mutationFn: (member: MemberView) => startupsAPI.removeMember(ref, member.userId),
    onSuccess: (_d, member) => (member.userId === user?.id ? navigate("/dashboard") : refresh()),
  });

  const canInvite = rights.manageTeam && startup.status !== "discontinued";

  return (
    <div className="space-y-6">
      <SectionHeader title="Team" description="Everyone on the team gets this dashboard." />
      {team.isLoading ? (
        <Loading />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(team.data?.members ?? []).map((member) => {
            const self = member.userId === user?.id;
            return (
              <Panel key={member.userId} className="flex items-center gap-3">
                <Avatar name={member.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {member.name} {self && <span className="text-xs font-normal text-muted-foreground">(you)</span>}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", ROLE_STYLE[member.role])}>
                      {member.title || MEMBER_ROLE_LABELS[member.role]}
                    </span>
                    <span className="text-xs text-muted-foreground">{member.tag}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">Joined {formatDate(member.joinedAt)}</p>
                </div>
                {member.role !== "founder" && (rights.manageTeam || self) && (
                  <Button
                    variant="ghost"
                    size="icon"
                    title={self ? "Leave the team" : "Remove"}
                    onClick={() =>
                      window.confirm(self ? `Leave ${startup.name}?` : `Remove ${member.name} from the team?`) &&
                      remove.mutate(member)
                    }
                  >
                    {self ? <LogOut size={17} /> : <UserMinus size={17} />}
                  </Button>
                )}
              </Panel>
            );
          })}
        </div>
      )}

      {canInvite && (
        <Panel>
          <h2 className="font-bold">Invite someone</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            We email them. They register (or log in) with that email and accept the invite.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,12rem)_auto]">
            <Input
              type="email"
              placeholder="Their email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-label="Email"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as "founder" | "cofounder" | "member")}
              className="h-10 rounded-md border bg-background px-2 text-sm"
              aria-label="Role"
            >
              {rights.isAdmin && !startup.hasFounderAccount && <option value="founder">Founder</option>}
              <option value="cofounder">Co-founder</option>
              <option value="member">Team member</option>
            </select>
            <Input
              placeholder="Title (e.g. CTO)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-label="Title"
            />
            <Button onClick={() => invite.mutate()} disabled={!email || invite.isPending}>
              {invite.isPending ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />} Invite
            </Button>
          </div>
          {invite.isError && <p className="mt-2 text-sm text-destructive">{errorMessage(invite.error)}</p>}
          {invite.isSuccess && <p className="mt-2 text-sm text-emerald-600">Invite sent.</p>}

          {(team.data?.invites.length ?? 0) > 0 && (
            <div className="mt-5 space-y-2 border-t pt-4">
              <h3 className="text-sm font-semibold">Waiting to accept</h3>
              {team.data!.invites.map((inv) => (
                <div key={inv.id} className="flex items-center gap-3 rounded-lg bg-muted/50 px-3 py-2 text-sm">
                  <Mail size={16} className="shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">
                    {inv.email} · {inv.title || MEMBER_ROLE_LABELS[inv.role]}
                  </span>
                  <span className="hidden text-xs text-muted-foreground sm:inline">
                    until {formatDate(inv.expiresAt)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => revoke.mutate(inv.id)}
                    aria-label="Cancel invite"
                  >
                    <X size={15} />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
