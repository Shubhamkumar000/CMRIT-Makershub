import {
  AI_CONSENT_TEXT,
  APPLICATION_FORMS,
  answersSchema,
  isFieldShown,
  type ApplicationAnswers,
  type ApplicationTrack,
} from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Lightbulb, Loader2, Rocket, Send } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { errorMessage } from "@/lib/format";
import { ApiError } from "@/lib/http";
import { cn } from "@/lib/utils";
import { applicationsAPI } from "../api";
import { AnswersView } from "../components/AnswersView";
import { FieldInput } from "../components/FieldInput";

type Errors = Record<string, string>;

const isTrack = (value: string | undefined): value is ApplicationTrack => value === "startup" || value === "idea";

// Errors by "section.field", from validating the whole set of answers.
function validate(track: ApplicationTrack, answers: ApplicationAnswers): Errors {
  const result = answersSchema(track).safeParse(answers);
  if (result.success) return {};
  const errors: Errors = {};
  for (const issue of result.error.issues) {
    const key = issue.path.slice(0, 2).join(".");
    errors[key] ??= issue.message;
  }
  return errors;
}

// The application form: one section per step, a review step, then submit. Used to apply (/apply/:track) and to
// edit an application that is still waiting for review (/applications/:id/edit).
export default function ApplyPage() {
  const params = useParams<{ track?: string; id?: string }>();
  const editingId = params.id;
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const existing = useQuery({
    queryKey: ["application", editingId],
    queryFn: () => applicationsAPI.get(editingId!),
    enabled: Boolean(editingId),
  });
  const mine = useQuery({ queryKey: ["applications", "mine"], queryFn: applicationsAPI.mine, enabled: !editingId });

  const track: ApplicationTrack | null = editingId
    ? (existing.data?.application.track ?? null)
    : isTrack(params.track)
      ? params.track
      : null;
  const form = track ? APPLICATION_FORMS[track] : null;
  const draftKey = track && user && !editingId ? `mh.application-draft.${user.id}.${track}` : null;

  const [answers, setAnswers] = useState<ApplicationAnswers>({});
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [consent, setConsent] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  // Start from the saved draft (new application) or the application being edited.
  useEffect(() => {
    if (loaded || !track) return;
    if (editingId) {
      if (!existing.data) return;
      setAnswers(existing.data.application.answers);
    } else if (draftKey) {
      try {
        const saved = localStorage.getItem(draftKey);
        if (saved) setAnswers(JSON.parse(saved));
      } catch {
        // A broken draft starts empty.
      }
    }
    setLoaded(true);
  }, [loaded, track, editingId, existing.data, draftKey]);

  // Keep the draft as the applicant types.
  useEffect(() => {
    if (loaded && draftKey) localStorage.setItem(draftKey, JSON.stringify(answers));
  }, [answers, loaded, draftKey]);

  const submit = useMutation({
    mutationFn: () =>
      editingId ? applicationsAPI.update(editingId, answers) : applicationsAPI.submit(track!, answers),
    onSuccess: () => {
      if (draftKey) localStorage.removeItem(draftKey);
      queryClient.invalidateQueries({ queryKey: ["applications"] });
      queryClient.invalidateQueries({ queryKey: ["application"] });
    },
  });

  const sections = form?.sections ?? [];
  const reviewStep = sections.length;
  const sectionErrorCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const key of Object.keys(errors)) {
      const section = key.split(".")[0]!;
      counts.set(section, (counts.get(section) ?? 0) + 1);
    }
    return counts;
  }, [errors]);

  if (!editingId && !isTrack(params.track)) return <Navigate to="/apply" replace />;

  const goTo = (next: number) => {
    setStep(next);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const setValue = (sectionKey: string, fieldKey: string, value: unknown) => {
    setAnswers((prev) => ({ ...prev, [sectionKey]: { ...(prev[sectionKey] ?? {}), [fieldKey]: value } }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[`${sectionKey}.${fieldKey}`];
      return next;
    });
  };

  const next = () => {
    if (!track) return;
    const section = sections[step]!;
    const all = validate(track, answers);
    const here = Object.fromEntries(Object.entries(all).filter(([key]) => key.startsWith(`${section.key}.`)));
    setErrors((prev) => ({
      ...Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith(`${section.key}.`))),
      ...here,
    }));
    if (Object.keys(here).length === 0) goTo(step + 1);
  };

  const handleSubmit = () => {
    if (!track) return;
    const all = validate(track, answers);
    setErrors(all);
    const firstBad = sections.findIndex((s) => Object.keys(all).some((key) => key.startsWith(`${s.key}.`)));
    if (firstBad >= 0) return goTo(firstBad);
    submit.mutate();
  };

  // --- States before the form ---

  const loading = (editingId && existing.isLoading) || (!editingId && mine.isLoading) || !loaded;
  const active = mine.data?.applications.find((a) => a.canWithdraw);

  if (submit.isSuccess) {
    const application = submit.data.application;
    return (
      <div className="min-h-screen bg-gradient-to-b from-primary/5 to-background">
        <PageHeader
          title={editingId ? "Application updated" : "Application submitted"}
          backTo="/dashboard?tab=incubation"
          width="narrow"
        />
        <main className="mx-auto max-w-2xl px-4 py-12 text-center">
          <CheckCircle2 className="mx-auto text-emerald-500" size={64} strokeWidth={1.5} />
          <h2 className="mt-4 text-2xl font-bold">
            {editingId ? "Your changes are saved" : "Thank you for applying!"}
          </h2>
          <p className="mt-2 text-muted-foreground">
            Reference <span className="font-mono font-semibold text-foreground">{application.reference}</span>
          </p>
          <ol className="mx-auto mt-8 max-w-md space-y-4 text-left">
            {[
              ["The incubation team reviews your application.", "You can still edit it until the review starts."],
              [
                "If it is a good fit, they schedule a meeting with you.",
                "You'll get the invite in the app and by email.",
              ],
              ["After the meeting they decide.", "Incubated startups get their own startup dashboard."],
            ].map(([title, detail], i) => (
              <li key={title} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                  {i + 1}
                </span>
                <div>
                  <p className="font-semibold">{title}</p>
                  <p className="text-sm text-muted-foreground">{detail}</p>
                </div>
              </li>
            ))}
          </ol>
          <Button className="mt-10" size="lg" onClick={() => navigate("/dashboard?tab=incubation")}>
            Track your application
          </Button>
        </main>
      </div>
    );
  }

  const TrackIcon = track === "idea" ? Lightbulb : Rocket;
  const progress = Math.round((Math.min(step, reviewStep) / reviewStep) * 100);

  return (
    <div className="min-h-screen bg-muted/30" ref={topRef}>
      <PageHeader
        title={editingId ? "Edit your application" : (form?.title ?? "Apply")}
        subtitle="CMRIT Incubation Centre"
        icon={TrackIcon}
        backTo={editingId ? "/dashboard?tab=incubation" : "/apply"}
      />
      {editingId && existing.isError ? (
        <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <h2 className="text-xl font-bold">This application can't be opened</h2>
          <p className="mt-2 text-muted-foreground">{errorMessage(existing.error)}</p>
          <Button asChild className="mt-6">
            <Link to="/dashboard?tab=incubation">Go to my dashboard</Link>
          </Button>
        </main>
      ) : loading ? (
        <div className="flex justify-center py-24">
          <Loader2 className="animate-spin text-primary" size={32} />
        </div>
      ) : active && !editingId ? (
        <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <h2 className="text-xl font-bold">You already have an application in progress</h2>
          <p className="mt-2 text-muted-foreground">
            <span className="font-semibold text-foreground">{active.ventureName}</span> is{" "}
            {active.statusLabel.toLowerCase()}. You can apply again once it has a decision.
          </p>
          <Button asChild className="mt-6">
            <Link to="/dashboard?tab=incubation">See your application</Link>
          </Button>
        </main>
      ) : editingId && existing.data && !existing.data.application.canEdit ? (
        <Navigate to="/dashboard?tab=incubation" replace />
      ) : form && track ? (
        <main className="mx-auto grid grid-cols-1 max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:py-10">
          {/* Steps */}
          <aside className="lg:sticky lg:top-6 lg:self-start">
            <div className="rounded-2xl border bg-card p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between text-xs font-semibold text-muted-foreground">
                <span>{step < reviewStep ? `Step ${step + 1} of ${reviewStep}` : "Review"}</span>
                <span>{progress}%</span>
              </div>
              <Progress value={progress} className="h-1.5 bg-muted" />
              <nav className="mt-4 hidden space-y-0.5 lg:block" aria-label="Form sections">
                {[...sections.map((s) => s.title), "Review & submit"].map((title, index) => {
                  const sectionKey = sections[index]?.key;
                  const bad = sectionKey ? (sectionErrorCount.get(sectionKey) ?? 0) : 0;
                  const done = index < step && !bad;
                  return (
                    <button
                      key={title}
                      type="button"
                      onClick={() => (index <= step || index === reviewStep ? goTo(index) : undefined)}
                      disabled={index > step && index !== reviewStep}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors",
                        index === step
                          ? "bg-primary/10 font-semibold text-primary"
                          : "text-muted-foreground hover:bg-muted",
                        index > step && index !== reviewStep && "cursor-default opacity-60 hover:bg-transparent",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold",
                          done && "border-emerald-500 bg-emerald-500 text-white",
                          bad > 0 && "border-destructive bg-destructive text-white",
                          index === step && !bad && "border-primary text-primary",
                        )}
                      >
                        {done ? <Check size={12} /> : bad > 0 ? "!" : index + 1}
                      </span>
                      <span className="truncate">{title}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </aside>

          {/* Current step */}
          <section className="min-w-0">
            {step < reviewStep ? (
              (() => {
                const section = sections[step]!;
                const values = answers[section.key] ?? {};
                return (
                  <div className="rounded-2xl border bg-card p-5 shadow-sm sm:p-8">
                    <p className="text-xs font-bold uppercase tracking-wider text-primary">{form.title}</p>
                    <h2 className="mt-1 text-2xl font-bold">{section.title}</h2>
                    {section.description && <p className="mt-1 text-sm text-muted-foreground">{section.description}</p>}
                    {step === 0 && (
                      <p className="mt-1 text-sm text-muted-foreground">{form.intro} Fields marked * are required.</p>
                    )}
                    <div className="mt-6 space-y-6">
                      {section.fields
                        .filter((field) => isFieldShown(field, values))
                        .map((field) => (
                          <FieldInput
                            key={field.key}
                            id={`f-${section.key}-${field.key}`}
                            field={field}
                            value={values[field.key]}
                            error={errors[`${section.key}.${field.key}`]}
                            onChange={(value) => setValue(section.key, field.key, value)}
                          />
                        ))}
                    </div>
                    <div className="mt-8 flex items-center justify-between gap-3 border-t pt-5">
                      <Button variant="ghost" onClick={() => goTo(step - 1)} disabled={step === 0}>
                        <ArrowLeft size={16} /> Back
                      </Button>
                      <Button onClick={next}>
                        {step === reviewStep - 1 ? "Review" : "Next"} <ArrowRight size={16} />
                      </Button>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="space-y-5">
                <div className="rounded-2xl border bg-card p-5 shadow-sm sm:p-8">
                  <h2 className="text-2xl font-bold">Review your answers</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Check everything once. You can edit your application until the review starts.
                  </p>
                </div>
                <AnswersView track={track} answers={answers} onEditSection={goTo} compact />
                <div className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
                  <label className="flex items-start gap-3 text-sm">
                    <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
                    <span>I confirm these answers are true. {AI_CONSENT_TEXT}</span>
                  </label>
                  {submit.isError && (
                    <p className="mt-3 text-sm font-medium text-destructive">
                      {submit.error instanceof ApiError && submit.error.fieldErrors[0]?.msg
                        ? submit.error.fieldErrors[0].msg
                        : errorMessage(submit.error)}
                    </p>
                  )}
                  <div className="mt-5 flex items-center justify-between gap-3">
                    <Button variant="ghost" onClick={() => goTo(reviewStep - 1)}>
                      <ArrowLeft size={16} /> Back
                    </Button>
                    <Button size="lg" onClick={handleSubmit} disabled={!consent || submit.isPending}>
                      {submit.isPending ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />}
                      {editingId ? "Save changes" : "Submit application"}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </main>
      ) : null}
    </div>
  );
}
