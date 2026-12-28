import { RESOURCE_CATEGORIES, RESOURCE_TYPES, resourceSchema, type ResourceInput } from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Eye, FileText, Loader2, Save, Send, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { RichText } from "@/components/common/RichText";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { resourcesAPI } from "@/features/resources/api";
import { uploadsAPI } from "@/features/uploads/api";
import { errorMessage } from "@/lib/format";
import { imageUrl } from "@/lib/media";
import { cn } from "@/lib/utils";

const blank = (): ResourceInput => ({
  title: "",
  shortDescription: "",
  category: "Guides & Documents",
  type: "Guide",
  description: "",
  tags: [],
  fileUrl: "",
  externalUrl: "",
  videoUrl: "",
  thumbnail: "",
  author: "",
  organization: "",
  status: "Draft",
  featured: false,
});

export default function AdminResourceEditor() {
  const { id } = useParams();
  const isNew = !id || id === "new";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const existing = useQuery({ queryKey: ["resource", id], queryFn: () => resourcesAPI.get(id!), enabled: !isNew });
  const [value, setValue] = useState<ResourceInput>(blank);
  const [tags, setTags] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [uploading, setUploading] = useState<"thumbnail" | "file" | null>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (existing.data) {
      const { id: _id, views: _v, downloads: _d, createdAt: _c, updatedAt: _u, ...input } = existing.data;
      setValue(input);
      setTags(input.tags.join(", "));
    }
  }, [existing.data]);
  const set = <K extends keyof ResourceInput>(key: K, v: ResourceInput[K]) => setValue((s) => ({ ...s, [key]: v }));

  const save = useMutation({
    mutationFn: async (status: ResourceInput["status"]) => {
      const parsed = resourceSchema.safeParse({
        ...value,
        status,
        tags: tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      });
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the form");
      return isNew ? resourcesAPI.create(parsed.data) : resourcesAPI.update(id!, parsed.data);
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "resources"] });
      void queryClient.invalidateQueries({ queryKey: ["resources"] });
      queryClient.setQueryData(["resource", saved.id], saved);
      setError(null);
      setValue((v) => ({ ...v, status: saved.status }));
      if (isNew) navigate(`/admin/resources/${saved.id}`, { replace: true });
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const upload = async (file: File | undefined, kind: "thumbnail" | "file") => {
    if (!file) return;
    setUploading(kind);
    try {
      const uploaded =
        kind === "thumbnail" ? await uploadsAPI.uploadImage(file) : await uploadsAPI.uploadResourceFile(file);
      set(kind === "thumbnail" ? "thumbnail" : "fileUrl", uploaded.url);
    } catch (err) {
      setError(errorMessage(err, "Upload failed"));
    } finally {
      setUploading(null);
    }
  };

  if (!isNew && existing.isLoading) return <Loader2 className="mx-auto mt-16 animate-spin text-primary" />;
  const text = (
    key: "title" | "author" | "organization" | "externalUrl" | "videoUrl",
    label: string,
    placeholder = "",
  ) => (
    <div className="space-y-1.5">
      <Label className="font-semibold">{label}</Label>
      <Input value={value[key]} onChange={(e) => set(key, e.target.value)} placeholder={placeholder} />
    </div>
  );

  return (
    <div className="space-y-5 pb-24">
      <Link
        to="/admin/resources"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={16} /> Resources
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{isNew ? "New resource" : value.title}</h1>
        {!isNew && (
          <span
            className={cn(
              "rounded-full px-3 py-1 text-xs font-bold",
              value.status === "Published" ? "bg-emerald-100 text-emerald-800" : "bg-muted",
            )}
          >
            {value.status === "Published" ? "Public" : "Draft"}
          </span>
        )}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
            {text("title", "Title", "e.g. Startup India Seed Fund Scheme, explained")}
            <div className="space-y-1.5">
              <Label className="font-semibold">Summary</Label>
              <Textarea
                rows={2}
                value={value.shortDescription}
                onChange={(e) => set("shortDescription", e.target.value)}
                placeholder="One or two lines shown on the card"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="font-semibold">Category</Label>
                <select
                  value={value.category}
                  onChange={(e) => set("category", e.target.value as ResourceInput["category"])}
                  className="h-10 w-full rounded-md border bg-background px-2 text-sm"
                >
                  {RESOURCE_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="font-semibold">Type</Label>
                <select
                  value={value.type}
                  onChange={(e) => set("type", e.target.value as ResourceInput["type"])}
                  className="h-10 w-full rounded-md border bg-background px-2 text-sm"
                >
                  {RESOURCE_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>
          </section>
          <section className="space-y-3 rounded-2xl border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <Label className="font-semibold">Article</Label>
              <button
                type="button"
                onClick={() => setPreview((p) => !p)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary"
              >
                <Eye size={13} /> {preview ? "Edit" : "Preview"}
              </button>
            </div>
            {preview ? (
              <div className="min-h-[16rem] rounded-xl border p-4">
                {value.description ? (
                  <RichText text={value.description} />
                ) : (
                  <p className="text-sm text-muted-foreground">Nothing written yet.</p>
                )}
              </div>
            ) : (
              <Textarea
                rows={16}
                value={value.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder={
                  "## Who can apply\n- Startups registered with DPIIT\n\n## How to apply\n1. Go to https://seedfund.startupindia.gov.in\n2. ..."
                }
              />
            )}
            <p className="text-xs text-muted-foreground">
              Use "## " for headings, "- " for bullets, "1. " for steps, **bold**; links become clickable.
            </p>
          </section>
          <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="font-bold">Attachments and links</h2>
            <div className="space-y-1.5">
              <Label className="font-semibold">File to download (PDF, Word, Excel, PowerPoint)</Label>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fileInput.current?.click()}
                  disabled={uploading !== null}
                >
                  {uploading === "file" ? <Loader2 className="animate-spin" size={14} /> : <Upload size={14} />}{" "}
                  {value.fileUrl ? "Replace file" : "Upload file"}
                </Button>
                {value.fileUrl && (
                  <>
                    <a
                      href={value.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-medium text-primary"
                    >
                      <FileText size={14} /> Current file
                    </a>
                    <Button variant="ghost" size="sm" onClick={() => set("fileUrl", "")}>
                      Remove
                    </Button>
                  </>
                )}
              </div>
              <input ref={fileInput} type="file" hidden onChange={(e) => upload(e.target.files?.[0], "file")} />
            </div>
            {text("externalUrl", "Link", "https://… (a website, portal or form)")}
            {text("videoUrl", "Video link", "YouTube links play on the page")}
          </section>
        </div>
        <aside className="space-y-5">
          <section className="space-y-3 rounded-2xl border bg-card p-5 shadow-sm">
            <Label className="font-semibold">Cover image</Label>
            {value.thumbnail ? (
              <img
                src={imageUrl(value.thumbnail, 600)}
                alt=""
                className="aspect-[16/9] w-full rounded-xl border object-cover"
              />
            ) : (
              <div className="flex aspect-[16/9] items-center justify-center rounded-xl border-2 border-dashed text-xs text-muted-foreground">
                No cover
              </div>
            )}
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => coverInput.current?.click()}
                disabled={uploading !== null}
              >
                {uploading === "thumbnail" ? <Loader2 className="animate-spin" size={14} /> : <Upload size={14} />}{" "}
                {value.thumbnail ? "Change" : "Upload"}
              </Button>
              {value.thumbnail && (
                <Button variant="ghost" size="sm" onClick={() => set("thumbnail", "")}>
                  Remove
                </Button>
              )}
            </div>
            <input
              ref={coverInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => upload(e.target.files?.[0], "thumbnail")}
            />
          </section>
          <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
            {text("author", "Author")}
            {text("organization", "Organisation", "e.g. Startup India")}
            <div className="space-y-1.5">
              <Label className="font-semibold">Tags</Label>
              <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="funding, dpiit, seed" />
            </div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <Switch checked={value.featured} onCheckedChange={(v) => set("featured", v)} /> Featured (shown first)
            </label>
          </section>
        </aside>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t lg:left-[232px] bg-background/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <p className="min-w-0 text-sm">
            {error ? (
              <span className="font-medium text-destructive">{error}</span>
            ) : (
              <span className="hidden text-muted-foreground sm:inline">
                Published resources are visible to everyone, no login needed.
              </span>
            )}
          </p>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" onClick={() => save.mutate("Draft")} disabled={save.isPending}>
              <Save size={16} /> {value.status === "Published" ? "Take down & save" : "Save draft"}
            </Button>
            <Button onClick={() => save.mutate("Published")} disabled={save.isPending}>
              {save.isPending ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />}{" "}
              {value.status === "Published" ? "Save" : "Publish"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
