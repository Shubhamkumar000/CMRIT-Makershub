import { APPLICATION_STATUS_LABELS, type ApplicationStatus } from "@makershub/shared";
import { cn } from "@/lib/utils";

const STYLES: Record<ApplicationStatus, string> = {
  submitted: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  in_review: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200",
  meeting_scheduled: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  on_hold: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  incubated: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  rejected: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200",
  withdrawn: "bg-muted text-muted-foreground",
};

export function ApplicationStatusBadge({ status, className }: { status: ApplicationStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        STYLES[status],
        className,
      )}
    >
      {APPLICATION_STATUS_LABELS[status]}
    </span>
  );
}
