import {
  EMPLOYEE_RANGES,
  ENTERPRISE_CATEGORIES,
  ENTERPRISE_CATEGORY_HINTS,
  INDIAN_STATES,
  MAJOR_ACTIVITIES,
  MSME_SUPPORT_OPTIONS,
  msmeApplicationSchema,
  ORGANISATION_TYPES,
  TURNOVER_RANGES,
} from "@makershub/shared";
import { useMutation } from "@tanstack/react-query";
import { Building2, CheckCircle2, Loader2, Send } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/layout/Navbar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/format";
import { ApiError } from "@/lib/http";
import { cn } from "@/lib/utils";
import { msmeAPI } from "../api";

type Values = Record<string, unknown>;

function Field({
  name,
  label,
  hint,
  required,
  errors,
  children,
}: {
  name: string;
  label: string;
  hint?: string;
  required?: boolean;
  errors: Record<string, string>;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5" id={`field-${name}`}>
      <label className="block text-sm font-semibold">
        {label}
        {required && <span className="ml-0.5 text-destructive">*</span>}
      </label>
      {children}
      {errors[name] ? (
        <p className="text-xs font-medium text-destructive">{errors[name]}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function Pills({
  options,
  value,
  onChange,
  multiple,
}: {
  options: readonly string[];
  value: unknown;
  onChange: (v: unknown) => void;
  multiple?: boolean;
}) {
  const selected = multiple ? ((value as string[]) ?? []) : [value as string];
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => {
        const on = selected.includes(option);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(multiple ? (on ? selected.filter((o) => o !== option) : [...selected, option]) : option)
            }
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
              on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:border-primary/50",
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

function Section({ title, step, children }: { title: string; step: number; children: ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-7">
      <h2 className="flex items-center gap-3 text-lg font-bold">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-sm text-primary-foreground">
          {step}
        </span>
        {title}
      </h2>
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

// "Connect your business" (/msme/connect): open to anyone, no account needed.
export default function ConnectBusinessPage() {
  const [values, setValues] = useState<Values>({ state: "Karnataka", supportOptions: [], company: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (name: string, value: unknown) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => ({ ...e, [name]: "" }));
  };
  const submit = useMutation({
    mutationFn: msmeAPI.apply,
    onError: (err) => {
      if (err instanceof ApiError && err.fieldErrors.length) {
        setErrors(Object.fromEntries(err.fieldErrors.map((f) => [f.path ?? "", f.msg ?? ""])));
      }
    },
  });

  const send = () => {
    const parsed = msmeApplicationSchema.safeParse({
      ...values,
      yearEstablished: values.yearEstablished ? Number(values.yearEstablished) : undefined,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      document.getElementById(`field-${Object.keys(next)[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    submit.mutate(parsed.data);
  };

  const text = (name: string, placeholder = "", props: React.ComponentProps<typeof Input> = {}) => (
    <Input
      value={(values[name] as string) ?? ""}
      onChange={(e) => set(name, e.target.value)}
      placeholder={placeholder}
      aria-invalid={Boolean(errors[name])}
      className={cn(errors[name] && "border-destructive")}
      {...props}
    />
  );
  const select = (name: string, options: readonly string[], placeholder: string) => (
    <select
      value={(values[name] as string) ?? ""}
      onChange={(e) => set(name, e.target.value)}
      className={cn("h-10 w-full rounded-md border bg-background px-3 text-sm", errors[name] && "border-destructive")}
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );

  if (submit.isSuccess) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-primary/10 to-background">
        <Navbar />
        <main className="mx-auto max-w-xl px-4 pb-16 pt-36 text-center">
          <CheckCircle2 className="mx-auto text-emerald-500" size={64} strokeWidth={1.5} />
          <h1 className="mt-4 text-2xl font-bold">Thank you! We've received your request.</h1>
          <p className="mt-2 text-muted-foreground">
            Reference <span className="font-mono font-semibold text-foreground">{submit.data.reference}</span>. A copy
            has been sent to your email.
          </p>
          <p className="mt-4 text-muted-foreground">
            The incubation team will review your details and contact you. Once you're onboarded, you'll get an email to
            set up your business dashboard.
          </p>
          <Button asChild className="mt-8">
            <Link to="/msme-hi">Back to MSME - HI</Link>
          </Button>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 pb-20 pt-28 sm:pt-32">
        <div className="text-center">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary">
            <Building2 size={14} /> MSME - HI
          </p>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">Connect your business</h1>
          <p className="mx-auto mt-2 max-w-xl text-muted-foreground">
            Tell us about your business and what you need. The CMRIT Incubation Centre will get in touch. It takes about
            5 minutes.
          </p>
        </div>

        <div className="mt-10 space-y-5">
          <Section step={1} title="About you">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field name="contactName" label="Your name" required errors={errors}>
                {text("contactName")}
              </Field>
              <Field name="designation" label="Your role" required errors={errors}>
                {text("designation", "e.g. Founder, Managing Director")}
              </Field>
              <Field name="email" label="Email" required errors={errors} hint="We'll send your invitation here.">
                {text("email", "", { type: "email" })}
              </Field>
              <Field name="phone" label="Phone" required errors={errors}>
                {text("phone", "", { type: "tel" })}
              </Field>
            </div>
          </Section>

          <Section step={2} title="Your business">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field name="businessName" label="Business name" required errors={errors}>
                {text("businessName")}
              </Field>
              <Field
                name="udyamNumber"
                label="Udyam registration number"
                required
                errors={errors}
                hint="As on your Udyam certificate, e.g. UDYAM-KR-03-0012345"
              >
                {text("udyamNumber", "UDYAM-XX-00-0000000", {
                  onChange: (e) => set("udyamNumber", e.target.value.toUpperCase()),
                })}
              </Field>
              <Field name="organisationType" label="Type of organisation" required errors={errors}>
                {select("organisationType", ORGANISATION_TYPES, "Choose")}
              </Field>
              <Field name="yearEstablished" label="Year started" required errors={errors}>
                {text("yearEstablished", "e.g. 2016", { type: "number", inputMode: "numeric" })}
              </Field>
            </div>
            <Field name="enterpriseCategory" label="Enterprise category (as per Udyam)" required errors={errors}>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {ENTERPRISE_CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => set("enterpriseCategory", c)}
                    className={cn(
                      "rounded-xl border p-3 text-left transition",
                      values.enterpriseCategory === c
                        ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                        : "hover:border-primary/40",
                    )}
                  >
                    <span className="block font-bold">{c}</span>
                    <span className="text-xs text-muted-foreground">{ENTERPRISE_CATEGORY_HINTS[c]}</span>
                  </button>
                ))}
              </div>
            </Field>
            <Field name="majorActivity" label="Main activity" required errors={errors}>
              <Pills
                options={MAJOR_ACTIVITIES}
                value={values.majorActivity}
                onChange={(v) => set("majorActivity", v)}
              />
            </Field>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field name="industry" label="Industry" required errors={errors}>
                {text("industry", "e.g. Precision machining, Food processing")}
              </Field>
              <Field name="turnover" label="Annual turnover" required errors={errors}>
                {select("turnover", TURNOVER_RANGES, "Choose")}
              </Field>
            </div>
            <Field name="employees" label="Employees" required errors={errors}>
              <Pills options={EMPLOYEE_RANGES} value={values.employees} onChange={(v) => set("employees", v)} />
            </Field>
            <Field name="productsServices" label="Products or services" required errors={errors}>
              {text("productsServices", "What do you make or offer?")}
            </Field>
            <Field name="description" label="About the business" required errors={errors}>
              <Textarea
                rows={4}
                value={(values.description as string) ?? ""}
                onChange={(e) => set("description", e.target.value)}
                placeholder="What you do, who your customers are, where you are today"
                className={cn(errors.description && "border-destructive")}
              />
            </Field>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field name="gstin" label="GSTIN (optional)" errors={errors}>
                {text("gstin", "", { onChange: (e) => set("gstin", e.target.value.toUpperCase()) })}
              </Field>
              <Field name="website" label="Website (optional)" errors={errors}>
                {text("website", "www.example.com")}
              </Field>
            </div>
          </Section>

          <Section step={3} title="Location">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field name="city" label="City" required errors={errors}>
                {text("city")}
              </Field>
              <Field name="state" label="State" required errors={errors}>
                {select("state", INDIAN_STATES, "Choose")}
              </Field>
            </div>
            <Field name="address" label="Address (optional)" errors={errors}>
              {text("address")}
            </Field>
          </Section>

          <Section step={4} title="How can we help?">
            <Field name="supportOptions" label="What do you need?" required errors={errors}>
              <Pills
                multiple
                options={MSME_SUPPORT_OPTIONS}
                value={values.supportOptions}
                onChange={(v) => set("supportOptions", v)}
              />
            </Field>
            <Field name="supportDetails" label="Tell us more (optional)" errors={errors}>
              <Textarea
                rows={3}
                value={(values.supportDetails as string) ?? ""}
                onChange={(e) => set("supportDetails", e.target.value)}
                placeholder="e.g. We need 10 hours on a 3D printer and two mechanical engineering interns for 3 months"
              />
            </Field>
            <Field name="howHeard" label="How did you hear about us? (optional)" errors={errors}>
              {text("howHeard")}
            </Field>
            {/* Hidden from people; bots fill it in. */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={(values.company as string) ?? ""}
              onChange={(e) => set("company", e.target.value)}
              className="hidden"
              aria-hidden
            />
            <label className="flex items-start gap-3 text-sm" id="field-consent">
              <Checkbox
                checked={values.consent === true}
                onCheckedChange={(v) => set("consent", v === true ? true : undefined)}
                className="mt-0.5"
              />
              <span>I confirm these details are correct and agree to be contacted by the CMRIT Incubation Centre.</span>
            </label>
            {errors.consent && <p className="text-xs font-medium text-destructive">{errors.consent}</p>}
          </Section>

          {submit.isError && (
            <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
              {errorMessage(submit.error)}
            </p>
          )}
          <div className="flex justify-end">
            <Button size="lg" onClick={send} disabled={submit.isPending}>
              {submit.isPending ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />} Send request
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
