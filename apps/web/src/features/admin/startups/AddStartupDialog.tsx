import { adminCreateStartupSchema, STARTUP_STAGES, type ListedFounder, type StartupStage } from "@makershub/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { type startupsAPI } from "@/features/startups/api";
import { errorMessage } from "@/lib/format";
import { apiRequest } from "@/lib/http";

export function FoundersEditor({
  founders,
  onChange,
}: {
  founders: ListedFounder[];
  onChange: (f: ListedFounder[]) => void;
}) {
  return (
    <div className="space-y-2">
      {founders.map((f, i) => (
        <div
          key={i}
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_minmax(0,1fr)_auto]"
        >
          <Input
            placeholder="Founder's name"
            value={f.name}
            onChange={(e) => onChange(founders.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
          />
          <select
            value={f.kind}
            onChange={(e) =>
              onChange(founders.map((x, j) => (j === i ? { ...x, kind: e.target.value as ListedFounder["kind"] } : x)))
            }
            className="order-3 h-10 rounded-md border bg-background px-2 text-sm sm:order-none"
            aria-label="Founder type"
          >
            <option value="faculty">CMRIT faculty</option>
            <option value="student">CMRIT student</option>
            <option value="other">Other</option>
          </select>
          <Input
            className="order-4 sm:order-none"
            placeholder={f.kind === "other" ? "Institution or company" : "—"}
            disabled={f.kind !== "other"}
            value={f.institution}
            onChange={(e) => onChange(founders.map((x, j) => (j === i ? { ...x, institution: e.target.value } : x)))}
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onChange(founders.filter((_, j) => j !== i))}
            disabled={founders.length === 1}
            aria-label="Remove founder"
          >
            <Trash2 size={16} />
          </Button>
        </div>
      ))}
      {founders.length < 6 && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange([...founders, { name: "", kind: "faculty", institution: "" }])}
        >
          <Plus size={14} /> Add a founder
        </Button>
      )}
    </div>
  );
}

// For startups already at the centre (no application): added straight away, optionally on the feed.
export function AddStartupDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [about, setAbout] = useState("");
  const [sector, setSector] = useState("");
  const [stage, setStage] = useState<StartupStage>("Prototype");
  const [founders, setFounders] = useState<ListedFounder[]>([{ name: "", kind: "faculty", institution: "" }]);
  const [founderEmail, setFounderEmail] = useState("");
  const [showOnFeed, setShowOnFeed] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: async () => {
      const parsed = adminCreateStartupSchema.safeParse({
        name,
        tagline,
        about,
        sector,
        stage,
        founders,
        founderEmail,
        showOnFeed,
      });
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the form");
      return apiRequest("/startups", { method: "POST", body: JSON.stringify(parsed.data) }) as ReturnType<
        typeof startupsAPI.get
      >;
    },
    onSuccess: ({ startup }) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "startups"] });
      onOpenChange(false);
      navigate(`/admin/startups/${startup.id}`);
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add a startup</DialogTitle>
          <DialogDescription>
            For a startup already at the centre that didn't apply through the platform. Its founders can join later.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="as-name">Name</Label>
              <Input id="as-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="as-sector">Sector</Label>
              <Input
                id="as-sector"
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                placeholder="e.g. Aerospace"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="as-tagline">Tagline</Label>
            <Input id="as-tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="as-about">About</Label>
            <Textarea id="as-about" rows={3} value={about} onChange={(e) => setAbout(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="as-stage">Stage</Label>
            <select
              id="as-stage"
              value={stage}
              onChange={(e) => setStage(e.target.value as StartupStage)}
              className="h-10 w-full rounded-md border bg-background px-2 text-sm sm:w-48"
            >
              {STARTUP_STAGES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Founders (shown on the feed)</Label>
            <FoundersEditor founders={founders} onChange={setFounders} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="as-email">Founder's email (optional)</Label>
            <Input
              id="as-email"
              type="email"
              value={founderEmail}
              onChange={(e) => setFounderEmail(e.target.value)}
              placeholder="We'll invite them to the startup dashboard"
            />
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <Switch checked={showOnFeed} onCheckedChange={setShowOnFeed} /> Show on the startup feed now
          </label>
          {error && <p className="text-sm font-medium text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => create.mutate()} disabled={create.isPending}>
            {create.isPending && <Loader2 className="animate-spin" size={16} />} Add startup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
