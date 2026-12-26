import type { FaultType, RepairEstimateView } from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Timer } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { errorMessage } from "@/lib/format";
import { recommendationsAPI } from "../api";
import { hoursText } from "../labels";

// Settings → how long repairs usually take, per kind of fault: the admin's starting guess and what the MakerSpace's
// own tickets have shown so far. The recommendation engine uses the learned figure once there are a few repairs.
export function RepairEstimates() {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ["recommendations", "estimates"], queryFn: recommendationsAPI.estimates });
  const [edits, setEdits] = useState<Partial<Record<FaultType, string>>>({});
  const save = useMutation({
    mutationFn: () =>
      recommendationsAPI.saveEstimates({
        typicalHours: Object.fromEntries(
          Object.entries(edits)
            .filter(([, v]) => v !== "" && Number(v) > 0)
            .map(([k, v]) => [k, Number(v)]),
        ),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(["recommendations", "estimates"], data);
      void queryClient.invalidateQueries({ queryKey: ["recommendations"] });
      setEdits({});
      toast({ title: "Repair estimates saved", description: "Recommendations have been updated." });
    },
    onError: (error) => toast({ title: "Could not save", description: errorMessage(error), variant: "destructive" }),
  });
  const changed = Object.values(edits).some((v) => v !== undefined && v !== "");

  const learnedText = (e: RepairEstimateView) =>
    e.resolvedCount === 0
      ? "No repairs yet"
      : `${hoursText(e.median)} typical (${hoursText(e.low)}–${hoursText(e.high)}) · ${e.resolvedCount} repair${e.resolvedCount === 1 ? "" : "s"}${e.openCount ? `, ${e.openCount} open` : ""}`;

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <div>
        <h2 className="flex items-center gap-2 font-semibold text-foreground">
          <Timer size={18} /> Repair time estimates
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          How long repairs usually take, in working hours (opening hours, 8 AM–4 PM). The recommendation engine starts
          from your guess and learns from the MakerSpace's own repairs as they are resolved.
        </p>
      </div>
      {!list.data ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="pb-2 pr-3 font-semibold">Kind of fault</th>
                <th className="pb-2 pr-3 font-semibold">Your starting guess (h)</th>
                <th className="pb-2 font-semibold">From past repairs</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {list.data.estimates.map((e) => (
                <tr key={e.faultType}>
                  <td className="py-2 pr-3 font-medium">{e.label}</td>
                  <td className="py-2 pr-3">
                    <Input
                      type="number"
                      min={0.25}
                      step={0.25}
                      className="h-8 w-24"
                      value={edits[e.faultType] ?? String(e.startingGuessHours)}
                      onChange={(ev) => setEdits((d) => ({ ...d, [e.faultType]: ev.target.value }))}
                      aria-label={`Starting guess for ${e.label}`}
                    />
                  </td>
                  <td className="py-2 text-muted-foreground">
                    {learnedText(e)}
                    {e.tier === "learned" && (
                      <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        in use
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Button disabled={!changed || save.isPending} onClick={() => save.mutate()}>
        {save.isPending ? "Saving..." : "Save estimates"}
      </Button>
    </section>
  );
}
