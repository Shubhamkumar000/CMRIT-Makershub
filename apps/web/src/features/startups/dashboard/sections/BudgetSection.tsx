import {
  INFLOW_CATEGORIES,
  makerspaceDateKey,
  OUTFLOW_CATEGORIES,
  type BudgetEntryInput,
  type BudgetEntryView,
  type BudgetKind,
} from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, FileText, Loader2, Pencil, Plus, Trash2, Upload, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { uploadsAPI } from "@/features/uploads/api";
import { errorMessage, formatDate, formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import { startupsAPI } from "../../api";
import { useStartup } from "../context";
import { Empty, Loading, Panel, SectionHeader } from "./common";

const monthShort = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });

function EntryDialog({
  open,
  onOpenChange,
  entry,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  entry: BudgetEntryView | null;
}) {
  const { ref } = useStartup();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const blank = (): BudgetEntryInput => ({
    kind: "outflow",
    amount: 0,
    date: makerspaceDateKey(new Date()),
    title: "",
    category: OUTFLOW_CATEGORIES[0],
    party: "",
    note: "",
    receiptUrl: "",
  });
  const [value, setValue] = useState<BudgetEntryInput>(blank);
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    if (!open) return;
    setValue(
      entry
        ? {
            kind: entry.kind,
            amount: entry.amount,
            date: entry.date,
            title: entry.title,
            category: entry.category,
            party: entry.party,
            note: entry.note,
            receiptUrl: entry.receiptUrl,
          }
        : blank(),
    );
  }, [open, entry]);
  const save = useMutation({
    mutationFn: () => startupsAPI.saveBudgetEntry(ref, value, entry?.id),
    onSuccess: () => {
      onOpenChange(false);
      void queryClient.invalidateQueries({ queryKey: ["budget", ref] });
    },
  });
  const categories: readonly string[] = value.kind === "inflow" ? INFLOW_CATEGORIES : OUTFLOW_CATEGORIES;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{entry ? "Edit entry" : "Add an entry"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-1">
            {(["inflow", "outflow"] as BudgetKind[]).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() =>
                  setValue((v) => ({
                    ...v,
                    kind,
                    category: (kind === "inflow" ? INFLOW_CATEGORIES : OUTFLOW_CATEGORIES)[0],
                  }))
                }
                className={cn(
                  "rounded-lg py-2 text-sm font-semibold transition",
                  value.kind === kind
                    ? kind === "inflow"
                      ? "bg-emerald-600 text-white"
                      : "bg-rose-600 text-white"
                    : "text-muted-foreground",
                )}
              >
                {kind === "inflow" ? "Money in" : "Money out"}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="b-amount">Amount (₹)</Label>
              <Input
                id="b-amount"
                type="number"
                min={1}
                value={value.amount || ""}
                onChange={(e) => setValue({ ...value, amount: Math.round(Number(e.target.value)) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-date">Date</Label>
              <Input
                id="b-date"
                type="date"
                value={value.date}
                onChange={(e) => setValue({ ...value, date: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="b-title">What was it?</Label>
            <Input
              id="b-title"
              placeholder={value.kind === "inflow" ? "e.g. Startup Karnataka grant" : "e.g. Sensors from Robu.in"}
              value={value.title}
              onChange={(e) => setValue({ ...value, title: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="b-cat">Category</Label>
              <select
                id="b-cat"
                value={value.category}
                onChange={(e) => setValue({ ...value, category: e.target.value })}
                className="h-10 w-full rounded-md border bg-background px-2 text-sm"
              >
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-party">{value.kind === "inflow" ? "From" : "Paid to"}</Label>
              <Input id="b-party" value={value.party} onChange={(e) => setValue({ ...value, party: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="b-note">Note</Label>
            <Textarea
              id="b-note"
              rows={2}
              value={value.note}
              onChange={(e) => setValue({ ...value, note: e.target.value })}
            />
          </div>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInput.current?.click()}
              disabled={uploading}
            >
              {uploading ? <Loader2 className="animate-spin" size={14} /> : <Upload size={14} />}{" "}
              {value.receiptUrl ? "Replace receipt" : "Attach receipt"}
            </Button>
            {value.receiptUrl && (
              <a
                href={value.receiptUrl}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-medium text-primary hover:underline"
              >
                View receipt
              </a>
            )}
            <input
              ref={fileInput}
              type="file"
              hidden
              accept=".pdf,image/*"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setUploading(true);
                try {
                  setValue((v) => ({ ...v, receiptUrl: "" }));
                  const uploaded = await uploadsAPI.uploadDocument(file);
                  setValue((v) => ({ ...v, receiptUrl: uploaded.url }));
                } finally {
                  setUploading(false);
                }
              }}
            />
          </div>
          {save.isError && <p className="text-sm text-destructive">{errorMessage(save.error)}</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || uploading}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function BudgetSection() {
  const { ref, startup } = useStartup();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<BudgetEntryView | null>(null);
  const [open, setOpen] = useState(false);
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["budget", ref],
    queryFn: () => startupsAPI.budget(ref),
  });
  const remove = useMutation({
    mutationFn: (id: string) => startupsAPI.deleteBudgetEntry(ref, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["budget", ref] }),
  });
  const editable = startup.status !== "discontinued";

  const summary = data?.summary;
  const maxMonth = Math.max(1, ...(summary?.byMonth ?? []).flatMap((m) => [m.inflow, m.outflow]));
  const outflowCategories = (summary?.byCategory ?? []).filter((c) => c.kind === "outflow");

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Budget"
        description="Keep a record of the money that comes in (your own, grants, prizes, investment) and where it goes. Only your team and the incubation centre see it."
        actions={
          editable && (
            <Button
              onClick={() => {
                setEditing(null);
                setOpen(true);
              }}
            >
              <Plus size={16} /> Add entry
            </Button>
          )
        }
      />
      {isLoading ? (
        <Loading />
      ) : isError || !summary ? (
        <Empty>{errorMessage(error, "The budget couldn't be loaded.")}</Empty>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              {
                label: "Money in",
                value: summary!.totalIn,
                icon: ArrowDownLeft,
                tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40",
              },
              {
                label: "Money out",
                value: summary!.totalOut,
                icon: ArrowUpRight,
                tone: "text-rose-600 bg-rose-50 dark:bg-rose-950/40",
              },
              { label: "Balance", value: summary!.balance, icon: Wallet, tone: "text-primary bg-primary/10" },
            ].map(({ label, value, icon: Icon, tone }) => (
              <Panel key={label} className="flex items-center gap-4">
                <span className={cn("rounded-xl p-2.5", tone)}>
                  <Icon size={20} />
                </span>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">{label}</p>
                  <p className="text-2xl font-extrabold tabular-nums">{formatRupees(value)}</p>
                </div>
              </Panel>
            ))}
          </div>

          {summary!.byMonth.length > 0 && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <Panel>
                <h2 className="font-bold">By month</h2>
                <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> In
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-rose-400" /> Out
                  </span>
                </div>
                <div className="mt-4 flex h-44 items-end gap-3 overflow-x-auto pb-1">
                  {summary!.byMonth.slice(-12).map((m) => (
                    <div key={m.month} className="flex min-w-[2.5rem] flex-1 flex-col items-center gap-1.5">
                      <div className="flex h-36 w-full items-end justify-center gap-1">
                        <div
                          className="w-1/2 max-w-4 rounded-t bg-emerald-500"
                          style={{ height: `${(m.inflow / maxMonth) * 100}%` }}
                          title={`In: ${formatRupees(m.inflow)}`}
                        />
                        <div
                          className="w-1/2 max-w-4 rounded-t bg-rose-400"
                          style={{ height: `${(m.outflow / maxMonth) * 100}%` }}
                          title={`Out: ${formatRupees(m.outflow)}`}
                        />
                      </div>
                      <span className="text-[11px] text-muted-foreground">{monthShort(m.month)}</span>
                    </div>
                  ))}
                </div>
              </Panel>
              <Panel>
                <h2 className="font-bold">Where the money goes</h2>
                {outflowCategories.length === 0 ? (
                  <p className="mt-3 text-sm text-muted-foreground">No spending recorded.</p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {outflowCategories.map((c) => (
                      <li key={c.category} className="text-sm">
                        <div className="flex justify-between gap-2">
                          <span className="truncate">{c.category}</span>
                          <span className="font-semibold tabular-nums">{formatRupees(c.amount)}</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-rose-400"
                            style={{ width: `${(c.amount / summary!.totalOut) * 100}%` }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          )}

          {data!.entries.length === 0 ? (
            <Empty>No entries yet. Add the first: money you put in, a grant you won, or something you bought.</Empty>
          ) : (
            <Panel className="p-0">
              <ul className="divide-y">
                {data!.entries.map((entry) => (
                  <li key={entry.id} className="flex items-center gap-3 px-5 py-3">
                    <span
                      className={cn(
                        "rounded-lg p-2",
                        entry.kind === "inflow"
                          ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40"
                          : "bg-rose-50 text-rose-600 dark:bg-rose-950/40",
                      )}
                    >
                      {entry.kind === "inflow" ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{entry.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatDate(`${entry.date}T00:00:00+05:30`)} · {entry.category}
                        {entry.party ? ` · ${entry.party}` : ""} · by {entry.addedBy.name}
                      </p>
                    </div>
                    {entry.receiptUrl && (
                      <a
                        href={entry.receiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-muted-foreground hover:text-foreground"
                        title="Receipt"
                      >
                        <FileText size={16} />
                      </a>
                    )}
                    <span
                      className={cn(
                        "shrink-0 font-semibold tabular-nums",
                        entry.kind === "inflow" ? "text-emerald-600" : "text-foreground",
                      )}
                    >
                      {entry.kind === "inflow" ? "+" : "−"}
                      {formatRupees(entry.amount)}
                    </span>
                    {editable && (
                      <div className="flex shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => {
                            setEditing(entry);
                            setOpen(true);
                          }}
                          aria-label="Edit"
                        >
                          <Pencil size={14} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => window.confirm("Delete this entry?") && remove.mutate(entry.id)}
                          aria-label="Delete"
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}
      <EntryDialog open={open} onOpenChange={setOpen} entry={editing} />
    </div>
  );
}
