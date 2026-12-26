import { SIGNAL_LABELS, SUMMARY_SECTION_TITLES, type ApplicationSummaryView } from "@makershub/shared";
import { AlertTriangle, CheckCircle2, HelpCircle, Link2, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

const LEVEL_STYLE = {
  high: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200",
  medium: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200",
  low: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200",
};
const LEVEL_BARS = { low: 1, medium: 2, high: 3 };

type Point = { text: string; sources: string[] };

function PointItem({
  point,
  onShowSources,
  icon,
}: {
  point: Point;
  onShowSources: (keys: string[]) => void;
  icon?: React.ReactNode;
}) {
  return (
    <li className="group flex gap-2.5">
      {icon ?? <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />}
      <span className="min-w-0 flex-1">
        {point.text}
        {point.sources.length > 0 && (
          <button
            type="button"
            onClick={() => onShowSources(point.sources)}
            className="ml-1.5 inline-flex items-center gap-0.5 rounded px-1 text-xs font-semibold text-primary opacity-70 hover:bg-primary/10 hover:opacity-100"
            title="Show the answers this is based on"
          >
            <Link2 size={11} /> {point.sources.length}
          </button>
        )}
      </span>
    </li>
  );
}

// The AI's structured summary of an application. Every point links to the answers it came from.
export function AiSummaryPanel({
  summary,
  onShowSources,
  onRegenerate,
  regenerating,
}: {
  summary: ApplicationSummaryView;
  onShowSources: (keys: string[]) => void;
  onRegenerate: () => void;
  regenerating: boolean;
}) {
  if (summary.status === "disabled") {
    return (
      <div className="rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
        <Sparkles className="mx-auto mb-2 text-muted-foreground" />
        AI summaries are not switched on. Read the full application instead.
      </div>
    );
  }
  if (summary.status === "pending") {
    return (
      <div className="space-y-4 rounded-2xl border bg-card p-6">
        <p className="flex items-center gap-2 text-sm font-medium text-violet-700 dark:text-violet-300">
          <Loader2 size={16} className="animate-spin" /> Writing the summary…
        </p>
        <Skeleton className="h-6 w-3/4" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
        <Skeleton className="h-28" />
      </div>
    );
  }
  if (summary.status === "failed" || !summary.summary) {
    return (
      <div className="rounded-2xl border bg-card p-8 text-center">
        <AlertTriangle className="mx-auto text-amber-500" />
        <p className="mt-2 text-sm">{summary.error ?? "The summary could not be created."}</p>
        <Button className="mt-4" variant="outline" onClick={onRegenerate} disabled={regenerating}>
          <RefreshCw size={15} /> Try again
        </Button>
      </div>
    );
  }

  const s = summary.summary;
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border bg-gradient-to-br from-violet-50 to-card p-5 dark:from-violet-950/30">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
          <Sparkles size={13} /> AI summary
        </p>
        <p className="mt-2 text-lg font-semibold leading-snug">{s.oneLiner}</p>
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {s.signals.map((signal) => (
            <div
              key={signal.key}
              className={cn("rounded-xl border p-3", LEVEL_STYLE[signal.level])}
              title={signal.reason}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">{SIGNAL_LABELS[signal.key]}</span>
                <span className="flex gap-0.5">
                  {[1, 2, 3].map((n) => (
                    <span
                      key={n}
                      className={cn(
                        "h-3 w-1 rounded-full",
                        n <= LEVEL_BARS[signal.level] ? "bg-current" : "bg-current opacity-20",
                      )}
                    />
                  ))}
                </span>
              </div>
              <p className="mt-1 text-sm font-bold capitalize">{signal.level}</p>
              <p className="mt-0.5 line-clamp-2 text-[11px] opacity-80">{signal.reason}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border bg-card p-5">
          <h3 className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 size={17} /> Strengths
          </h3>
          <ul className="mt-3 space-y-2 text-sm">
            {s.strengths.map((p) => (
              <PointItem key={p.text} point={p} onShowSources={onShowSources} />
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border bg-card p-5">
          <h3 className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-300">
            <AlertTriangle size={17} /> Gaps to check
          </h3>
          <ul className="mt-3 space-y-2 text-sm">
            {s.gaps.length === 0 ? (
              <li className="text-muted-foreground">None found.</li>
            ) : (
              s.gaps.map((p) => <PointItem key={p.text} point={p} onShowSources={onShowSources} />)
            )}
          </ul>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {s.sections.map((section) => (
          <div key={section.key} className="rounded-2xl border bg-card p-5">
            <h3 className="font-bold">{SUMMARY_SECTION_TITLES[section.key]}</h3>
            <ul className="mt-2.5 space-y-2 text-sm text-foreground/90">
              {section.points.map((p) => (
                <PointItem key={p.text} point={p} onShowSources={onShowSources} />
              ))}
            </ul>
          </div>
        ))}
      </div>

      {s.questions.length > 0 && (
        <div className="rounded-2xl border bg-card p-5">
          <h3 className="flex items-center gap-1.5 font-bold">
            <HelpCircle size={17} /> Questions to ask in the meeting
          </h3>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm">
            {s.questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ol>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Written by AI {summary.generatedAt ? timeAgo(summary.generatedAt) : ""} from the answers only (no names or
          contact details). It can be wrong: check the linked answers.
        </span>
        <button
          type="button"
          onClick={onRegenerate}
          disabled={regenerating}
          className="inline-flex items-center gap-1 font-semibold hover:text-foreground"
        >
          <RefreshCw size={12} className={cn(regenerating && "animate-spin")} /> Write again
        </button>
      </div>
    </div>
  );
}
