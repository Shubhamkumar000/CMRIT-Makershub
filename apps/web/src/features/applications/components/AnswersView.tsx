import { APPLICATION_FORMS, isFieldShown, type ApplicationAnswers, type ApplicationTrack } from "@makershub/shared";
import { FileText, Pencil } from "lucide-react";
import { imageUrl } from "@/lib/media";
import { cn } from "@/lib/utils";

type Props = {
  track: ApplicationTrack;
  answers: ApplicationAnswers;
  // Answer keys ("section.field") to highlight, e.g. the sources of an AI summary point.
  highlight?: ReadonlySet<string>;
  onEditSection?: (sectionIndex: number) => void;
  // Hide sections with no answers.
  compact?: boolean;
};

const isEmpty = (value: unknown) =>
  value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

function Value({ type, value }: { type: string; value: unknown }) {
  if (type === "document" && typeof value === "string") {
    return (
      <a
        href={value}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
      >
        <FileText size={15} /> Open file
      </a>
    );
  }
  if (type === "images" && Array.isArray(value)) {
    return (
      <div className="mt-1 flex flex-wrap gap-2">
        {(value as string[]).map((url) => (
          <a key={url} href={url} target="_blank" rel="noreferrer">
            <img src={imageUrl(url, 240)} alt="" className="h-20 w-28 rounded-md border object-cover" />
          </a>
        ))}
      </div>
    );
  }
  if (type === "url" && typeof value === "string") {
    return (
      <a href={value} target="_blank" rel="noreferrer" className="break-all font-medium text-primary hover:underline">
        {value}
      </a>
    );
  }
  if (Array.isArray(value)) {
    return (
      <div className="mt-1 flex flex-wrap gap-1.5">
        {value.map((v) => (
          <span
            key={String(v)}
            className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground"
          >
            {String(v)}
          </span>
        ))}
      </div>
    );
  }
  return <span className="whitespace-pre-wrap">{String(value)}</span>;
}

// The answers of an application, section by section, as the applicant gave them.
export function AnswersView({ track, answers, highlight, onEditSection, compact }: Props) {
  const form = APPLICATION_FORMS[track];
  return (
    <div className="space-y-4">
      {form.sections.map((section, index) => {
        const values = answers[section.key] ?? {};
        const fields = section.fields.filter((f) => isFieldShown(f, values));
        const answered = fields.filter((f) => !isEmpty(values[f.key]));
        if (compact && answered.length === 0) return null;
        return (
          <section key={section.key} className="rounded-xl border bg-card">
            <header className="flex items-center justify-between gap-2 border-b px-4 py-2.5">
              <h3 className="text-sm font-bold">{section.title}</h3>
              {onEditSection && (
                <button
                  type="button"
                  onClick={() => onEditSection(index)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  <Pencil size={12} /> Edit
                </button>
              )}
            </header>
            <dl className="divide-y">
              {(compact ? answered : fields).map((field) => {
                const key = `${section.key}.${field.key}`;
                const value = values[field.key];
                return (
                  <div
                    key={key}
                    id={`answer-${key}`}
                    className={cn(
                      "grid gap-1 px-4 py-2.5 text-sm transition-colors sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4",
                      highlight?.has(key) && "bg-amber-50 ring-2 ring-inset ring-amber-300 dark:bg-amber-950/30",
                    )}
                  >
                    <dt className="text-muted-foreground">{field.label}</dt>
                    <dd className="min-w-0 text-foreground">
                      {isEmpty(value) ? (
                        <span className="text-muted-foreground/70">Not answered</span>
                      ) : (
                        <Value type={field.type} value={value} />
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
        );
      })}
    </div>
  );
}
