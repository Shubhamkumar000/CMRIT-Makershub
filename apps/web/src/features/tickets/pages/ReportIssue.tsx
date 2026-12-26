import {
  createTicketSchema,
  FAULT_TYPE_INFO,
  ROOM_FAULT_TYPES,
  SEVERITIES,
  SEVERITY_ANSWERS,
  SEVERITY_QUESTION,
  type FaultType,
  type Severity,
} from "@makershub/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Wrench } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { errorMessage } from "@/lib/format";
import { ticketsAPI } from "../api";
import { ItemPicker, OTHER } from "../components/ItemPicker";
import { PhotoUploader } from "../components/PhotoUploader";

type Errors = Partial<Record<"item" | "location" | "title" | "description" | "faultType" | "severity", string>>;

const FieldError = ({ message }: { message?: string }) =>
  message ? <p className="mt-1 text-sm text-destructive">{message}</p> : null;

export default function ReportIssue() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<string | null>(null);
  const [location, setLocation] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  // A room (or a place not in the list) needs to say what the problem is; equipment has its own type.
  const [isRoom, setIsRoom] = useState(false);
  const [faultType, setFaultType] = useState<FaultType | null>(null);
  const [severity, setSeverity] = useState<Severity | null>(null);
  const [errors, setErrors] = useState<Errors>({});

  const create = useMutation({
    mutationFn: ticketsAPI.create,
    onSuccess: ({ ticket }) => {
      void queryClient.invalidateQueries({ queryKey: ["tickets"] });
      toast({
        title: `Ticket ${ticket.reference} raised`,
        description: "We'll keep you posted here and in your notifications.",
      });
      navigate(`/tickets/${ticket.id}`, { replace: true });
    },
    onError: (error) =>
      toast({ title: "Could not raise the ticket", description: errorMessage(error), variant: "destructive" }),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!target) return setErrors({ item: "Choose what has the problem" });
    const asksType = isRoom || target === OTHER;
    if (asksType && !faultType) return setErrors({ faultType: "Choose what the problem is" });
    if (!severity) return setErrors({ severity: "Say whether it can still be used" });
    const body = {
      itemId: target === OTHER ? null : target,
      location,
      title,
      description,
      photos,
      severity,
      faultType: asksType ? faultType : null,
    };
    const parsed = createTicketSchema.safeParse(body);
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) next[issue.path[0] as keyof Errors] ??= issue.message;
      return setErrors(next);
    }
    setErrors({});
    create.mutate(parsed.data);
  };

  const isOther = target === OTHER;

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title="Report an issue"
        subtitle="Something broken or not working? Tell us."
        icon={Wrench}
        width="narrow"
      />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <form
          onSubmit={submit}
          className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-sm md:p-8"
          noValidate
        >
          <div>
            <Label>What has the problem? *</Label>
            <div className="mt-1.5">
              <ItemPicker
                value={target}
                invalid={Boolean(errors.item)}
                onChange={(value, item) => {
                  setTarget(value);
                  setIsRoom(item?.kind === "room");
                  setErrors((e) => ({ ...e, item: undefined }));
                }}
              />
            </div>
            <FieldError message={errors.item} />
          </div>

          {(isRoom || isOther) && (
            <div>
              <Label>What's the problem? *</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {ROOM_FAULT_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setFaultType(t);
                      setErrors((e) => ({ ...e, faultType: undefined }));
                    }}
                    aria-pressed={faultType === t}
                    className={`rounded-full border px-3 py-1.5 text-sm ${faultType === t ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:border-primary/50"}`}
                  >
                    {FAULT_TYPE_INFO[t].label}
                  </button>
                ))}
              </div>
              <FieldError message={errors.faultType} />
            </div>
          )}

          <div>
            <Label>{SEVERITY_QUESTION} *</Label>
            <div className="mt-2 flex flex-wrap gap-2">
              {SEVERITIES.map((sv) => (
                <button
                  key={sv}
                  type="button"
                  onClick={() => {
                    setSeverity(sv);
                    setErrors((e) => ({ ...e, severity: undefined }));
                  }}
                  aria-pressed={severity === sv}
                  className={`rounded-full border px-3 py-1.5 text-sm ${severity === sv ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:border-primary/50"}`}
                >
                  {SEVERITY_ANSWERS[sv]}
                </button>
              ))}
            </div>
            <FieldError message={errors.severity} />
          </div>

          <div>
            <Label htmlFor="location">{isOther ? "Where is it? *" : "Where exactly? (optional)"}</Label>
            <Input
              id="location"
              className="mt-1.5"
              placeholder={
                isOther ? "e.g. Incubation centre, 2nd floor, near the lift" : "e.g. second printer from the door"
              }
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              aria-invalid={Boolean(errors.location)}
            />
            <FieldError message={errors.location} />
          </div>

          <div>
            <Label htmlFor="title">Short summary *</Label>
            <Input
              id="title"
              className="mt-1.5"
              placeholder="e.g. Projector shows no picture"
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              aria-invalid={Boolean(errors.title)}
            />
            <FieldError message={errors.title} />
          </div>

          <div>
            <Label htmlFor="description">What is happening? *</Label>
            <Textarea
              id="description"
              className="mt-1.5 min-h-[120px]"
              placeholder="What did you notice, since when, and anything you already tried."
              value={description}
              maxLength={2000}
              onChange={(e) => setDescription(e.target.value)}
              aria-invalid={Boolean(errors.description)}
            />
            <FieldError message={errors.description} />
          </div>

          <div>
            <Label>Photos (optional, up to 3)</Label>
            <p className="mb-2 text-xs text-muted-foreground">A photo often saves a lot of back and forth.</p>
            <PhotoUploader photos={photos} onChange={setPhotos} />
          </div>

          <Button type="submit" size="lg" className="w-full gap-2" disabled={create.isPending}>
            {create.isPending && <Loader2 size={16} className="animate-spin" />}
            {create.isPending ? "Sending..." : "Raise ticket"}
          </Button>
        </form>
      </main>
    </div>
  );
}
