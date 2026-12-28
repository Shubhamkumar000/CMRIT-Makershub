import { useAuth } from "@/features/auth/hooks/useAuth";
import { MeetingsPanel } from "@/features/meetings/components/MeetingsPanel";
import { useStartup } from "../context";

export function MeetingsSection() {
  const { ref, role, startup } = useStartup();
  const { user } = useAuth();
  return (
    <MeetingsPanel
      startupRef={ref}
      selfKey={role === "admin" ? "admin" : (user?.id ?? "")}
      canSchedule={startup.status !== "discontinued"}
    />
  );
}
