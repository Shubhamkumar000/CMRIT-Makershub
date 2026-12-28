import type { MyInviteView } from "@makershub/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { startupsAPI } from "./api";

// Accepting or declining a team invite; accepting opens the startup dashboard.
export function useInviteResponse() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: ({ invite, accept }: { invite: MyInviteView; accept: boolean }) =>
      startupsAPI.respondToInvite(invite.id, accept),
    onSuccess: ({ startup }) => {
      void queryClient.invalidateQueries({ queryKey: ["invites"] });
      void queryClient.invalidateQueries({ queryKey: ["startups", "mine"] });
      if (startup) navigate(`/startup/${startup.slug}`);
    },
  });
}
