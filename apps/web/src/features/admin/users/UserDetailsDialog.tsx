import { ACCOUNT_TYPE_LABELS, type AccountType } from "@makershub/shared";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { adminUsersAPI, type AdminUser, type UserActivity } from "./api";

const Row = ({ label, value }: { label: string; value?: string | number | null }) =>
  value === undefined || value === null || value === "" ? null : (
    <div className="flex justify-between gap-4 py-1.5 border-b border-border/50 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium break-all">{value}</span>
    </div>
  );

export const accountTypeLabel = (user: AdminUser) =>
  user.accountType === "admin"
    ? "Admin"
    : user.accountType
      ? ACCOUNT_TYPE_LABELS[user.accountType as AccountType]
      : "Profile incomplete";

type Props = { userId: string | null; onClose: () => void; onChanged: (user: AdminUser) => void };

export function UserDetailsDialog({ userId, onClose, onChanged }: Props) {
  const [data, setData] = useState<{ user: AdminUser; activity: UserActivity } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setData(null);
    setReason("");
    if (!userId) return;
    adminUsersAPI
      .get(userId)
      .then(setData)
      .catch((error: unknown) =>
        toast({ title: error instanceof Error ? error.message : "Could not load user", variant: "destructive" }),
      );
  }, [userId]);

  const setStatus = async (status: "active" | "blocked") => {
    if (!data) return;
    setBusy(true);
    try {
      const { user, message } = await adminUsersAPI.setStatus(data.user.id, { status, reason: reason || undefined });
      setData({ ...data, user });
      onChanged(user);
      toast({ title: message });
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : "Could not update", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const user = data?.user;
  return (
    <Dialog open={userId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{user?.name ?? "Loading..."}</DialogTitle>
        </DialogHeader>
        {user && data && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">{accountTypeLabel(user)}</Badge>
              {user.roles.includes("msme") && <Badge variant="outline">MSME owner</Badge>}
              <Badge variant={user.emailVerified ? "default" : "outline"}>
                {user.emailVerified ? "Verified" : "Not verified"}
              </Badge>
              {user.status === "blocked" && <Badge variant="destructive">Blocked</Badge>}
            </div>
            <div>
              <Row label="Email" value={user.email} />
              <Row label="Waiting to confirm" value={user.pendingEmail} />
              <Row label="Phone" value={user.phone} />
              <Row label="USN" value={user.usn} />
              <Row label="Department" value={user.department} />
              <Row label="HOD" value={user.hodName} />
              <Row label="Institution" value={user.institution} />
              <Row label="Place" value={user.place} />
              <Row label="Purpose" value={user.visitPurpose} />
              <Row
                label="Joined"
                value={new Date(user.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
              />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-1">Activity</p>
              <Row label="Bookings" value={data.activity.bookings} />
              <Row label="Tickets" value={data.activity.tickets} />
              <Row label="Startup/idea applications" value={data.activity.applications} />
              <Row
                label="MSME"
                value={
                  data.activity.msme ? `${data.activity.msme.businessName} (${data.activity.msme.status})` : "None"
                }
              />
            </div>

            {user.accountType !== "admin" &&
              (user.status === "blocked" ? (
                <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                  <p className="text-sm">
                    Blocked{user.statusReason ? `: ${user.statusReason}` : ""}. They cannot log in.
                  </p>
                  <Button variant="outline" disabled={busy} onClick={() => setStatus("active")}>
                    Unblock account
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <Textarea
                    placeholder="Reason for blocking (optional, visible only to admins)"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={2}
                  />
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="destructive" disabled={busy}>
                        Block account
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Block {user.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          They are logged out everywhere at once and can't log in until you unblock them.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Keep active</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          onClick={() => setStatus("blocked")}
                        >
                          Block account
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                  <p className="text-xs text-muted-foreground">Blocking logs them out everywhere immediately.</p>
                </div>
              ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
