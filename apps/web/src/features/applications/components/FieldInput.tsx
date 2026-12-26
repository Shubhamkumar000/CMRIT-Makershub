import type { FormField } from "@makershub/shared";
import { FileText, ImagePlus, Loader2, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { uploadsAPI } from "@/features/uploads/api";
import { errorMessage } from "@/lib/format";
import { imageUrl } from "@/lib/media";
import { cn } from "@/lib/utils";

type Props = {
  field: FormField;
  value: unknown;
  error?: string;
  onChange: (value: unknown) => void;
  id: string;
};

const fileName = (url: string) => decodeURIComponent(url.split("/").pop() ?? "file").replace(/^v\d+_/, "");

// One form field of the application, rendered from its definition.
export function FieldInput({ field, value, error, onChange, id }: Props) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const invalid = Boolean(error);
  const describedBy = error ? `${id}-error` : field.help ? `${id}-help` : undefined;
  const common = { id, "aria-invalid": invalid, "aria-describedby": describedBy };

  const upload = async (files: FileList | null, kind: "document" | "images") => {
    if (!files?.length) return;
    setUploadError(null);
    setUploading(true);
    try {
      if (kind === "document") {
        onChange((await uploadsAPI.uploadDocument(files[0]!)).url);
      } else {
        const current = Array.isArray(value) ? (value as string[]) : [];
        const room = (field.max ?? 5) - current.length;
        const picked = Array.from(files).slice(0, room);
        const urls: string[] = [];
        for (const file of picked) urls.push((await uploadsAPI.uploadImage(file)).url);
        onChange([...current, ...urls]);
      }
    } catch (err) {
      setUploadError(errorMessage(err, "The file could not be uploaded"));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  let control: React.ReactNode;
  switch (field.type) {
    case "textarea": {
      const text = typeof value === "string" ? value : "";
      control = (
        <div className="relative">
          <Textarea
            {...common}
            rows={field.max && field.max > 1200 ? 5 : 3}
            value={text}
            placeholder={field.placeholder}
            onChange={(e) => onChange(e.target.value)}
            className={cn("resize-y pb-6", invalid && "border-destructive")}
          />
          {field.max && (
            <span
              className={cn(
                "pointer-events-none absolute bottom-1.5 right-2.5 text-[11px] tabular-nums text-muted-foreground",
                text.length > field.max && "text-destructive",
              )}
            >
              {text.length}/{field.max}
            </span>
          )}
        </div>
      );
      break;
    }
    case "text":
    case "url":
      control = (
        <Input
          {...common}
          type={field.type === "url" ? "url" : "text"}
          inputMode={field.type === "url" ? "url" : undefined}
          value={typeof value === "string" ? value : ""}
          placeholder={field.placeholder ?? (field.type === "url" ? "https://" : undefined)}
          maxLength={field.max ? field.max + 20 : undefined}
          onChange={(e) => onChange(e.target.value)}
          className={cn(invalid && "border-destructive")}
        />
      );
      break;
    case "number":
      control = (
        <Input
          {...common}
          type="number"
          inputMode="numeric"
          min={0}
          max={field.max}
          value={value === null || value === undefined ? "" : String(value)}
          onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
          className={cn("max-w-[12rem]", invalid && "border-destructive")}
        />
      );
      break;
    case "select":
      control = (
        <div role="radiogroup" aria-labelledby={`${id}-label`} className="flex flex-wrap gap-2">
          {(field.options ?? []).map((option) => {
            const selected = value === option;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChange(selected && !field.required ? "" : option)}
                className={cn(
                  "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                  selected
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "border-border bg-background hover:border-primary/50 hover:bg-accent",
                  invalid && !selected && "border-destructive/60",
                )}
              >
                {option}
              </button>
            );
          })}
        </div>
      );
      break;
    case "multiselect": {
      const selected = Array.isArray(value) ? (value as string[]) : [];
      control = (
        <div aria-labelledby={`${id}-label`} className="flex flex-wrap gap-2">
          {(field.options ?? []).map((option) => {
            const on = selected.includes(option);
            return (
              <button
                key={option}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? selected.filter((o) => o !== option) : [...selected, option])}
                className={cn(
                  "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                  on
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-background hover:border-primary/50 hover:bg-accent",
                )}
              >
                {on ? "✓ " : ""}
                {option}
              </button>
            );
          })}
        </div>
      );
      break;
    }
    case "document": {
      const url = typeof value === "string" ? value : "";
      control = url ? (
        <div className="flex items-center gap-3 rounded-lg border bg-muted/40 px-3 py-2">
          <FileText className="shrink-0 text-primary" size={20} />
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
          >
            {fileName(url)}
          </a>
          <button
            type="button"
            onClick={() => onChange("")}
            className="rounded p-1 hover:bg-background"
            aria-label="Remove file"
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={uploading}
          className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-5 text-sm font-medium text-muted-foreground transition-colors hover:border-primary/60 hover:text-primary"
        >
          {uploading ? <Loader2 className="animate-spin" size={18} /> : <Upload size={18} />}
          {uploading ? "Uploading…" : "Choose a file"}
        </button>
      );
      break;
    }
    case "images": {
      const urls = Array.isArray(value) ? (value as string[]) : [];
      const max = field.max ?? 5;
      control = (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {urls.map((url) => (
            <div key={url} className="group relative aspect-square overflow-hidden rounded-lg border bg-muted">
              <img src={imageUrl(url, 300)} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(urls.filter((u) => u !== url))}
                className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white opacity-90 hover:bg-black/80"
                aria-label="Remove image"
              >
                <X size={14} />
              </button>
            </div>
          ))}
          {urls.length < max && (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={uploading}
              className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-xs font-medium text-muted-foreground hover:border-primary/60 hover:text-primary"
            >
              {uploading ? <Loader2 className="animate-spin" size={20} /> : <ImagePlus size={20} />}
              {uploading ? "Uploading" : "Add"}
            </button>
          )}
        </div>
      );
      break;
    }
  }

  return (
    <div className="space-y-2">
      <label id={`${id}-label`} htmlFor={id} className="block text-sm font-semibold text-foreground">
        {field.label}
        {field.required && <span className="ml-0.5 text-destructive">*</span>}
      </label>
      {control}
      {(field.type === "document" || field.type === "images") && (
        <input
          ref={fileInput}
          type="file"
          hidden
          multiple={field.type === "images"}
          accept={field.type === "images" ? "image/*" : ".pdf,.doc,.docx,.ppt,.pptx,application/pdf,image/*"}
          onChange={(e) => upload(e.target.files, field.type as "document" | "images")}
        />
      )}
      {field.help && !error && (
        <p id={`${id}-help`} className="text-xs text-muted-foreground">
          {field.help}
        </p>
      )}
      {(error || uploadError) && (
        <p id={`${id}-error`} className="text-xs font-medium text-destructive">
          {error ?? uploadError}
        </p>
      )}
    </div>
  );
}
