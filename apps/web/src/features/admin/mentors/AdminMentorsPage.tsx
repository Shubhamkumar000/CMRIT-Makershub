import { EXPERTISE_SUGGESTIONS, mentorSchema, type MentorInput, type MentorView } from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, GraduationCap, Link2, Loader2, Pencil, Plus, UserCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { mentorsAPI } from "@/features/mentors/api";
import { MentorAvatar } from "@/features/startups/dashboard/sections/MentorsSection";
import { uploadsAPI } from "@/features/uploads/api";
import { errorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";

const blank = (): MentorInput => ({
  name: "",
  email: "",
  photo: "",
  designation: "",
  department: "",
  expertise: [],
  bio: "",
  pastWork: "",
  links: [],
  capacity: 3,
  available: true,
});

function MentorDialog({
  mentor,
  open,
  onOpenChange,
}: {
  mentor: MentorView | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState<MentorInput>(blank);
  const [tag, setTag] = useState("");
  const [error, setError] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    setError(null);
    setTag("");
    setValue(
      mentor
        ? {
            name: mentor.name,
            email: mentor.email ?? "",
            photo: mentor.photo,
            designation: mentor.designation,
            department: mentor.department,
            expertise: mentor.expertise,
            bio: mentor.bio,
            pastWork: mentor.pastWork,
            links: mentor.links,
            capacity: mentor.capacity,
            available: mentor.available,
          }
        : blank(),
    );
  }, [open, mentor]);

  const save = useMutation({
    mutationFn: () => {
      const parsed = mentorSchema.safeParse(value);
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the form");
      return mentor ? mentorsAPI.update(mentor.id, parsed.data) : mentorsAPI.create(parsed.data);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "mentors"] });
      onOpenChange(false);
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const addTag = (t: string) => {
    const clean = t.trim();
    if (clean && !value.expertise.includes(clean) && value.expertise.length < 12)
      setValue((v) => ({ ...v, expertise: [...v.expertise, clean] }));
    setTag("");
  };
  const field = (key: "name" | "email" | "designation" | "department", label: string, placeholder = "") => (
    <div className="space-y-1.5">
      <Label htmlFor={`mt-${key}`}>{label}</Label>
      <Input
        id={`mt-${key}`}
        value={value[key]}
        placeholder={placeholder}
        onChange={(e) => setValue({ ...value, [key]: e.target.value })}
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{mentor ? `Edit ${mentor.name}` : "Add a mentor"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <MentorAvatar mentor={{ name: value.name || "?", photo: value.photo }} size={64} />
            <Button variant="outline" size="sm" onClick={() => photoInput.current?.click()}>
              {value.photo ? "Change photo" : "Upload photo"}
            </Button>
            <input
              ref={photoInput}
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const { url } = await uploadsAPI.uploadImage(file);
                setValue((v) => ({ ...v, photo: url }));
              }}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {field("name", "Name", "Dr. Kavya Rao")}
            {field("email", "Email (their login email)", "name@cmrit.ac.in")}
            {field("designation", "Designation", "Associate Professor")}
            {field("department", "Department", "ECE")}
          </div>
          <div className="space-y-2">
            <Label>Expertise</Label>
            <div className="flex flex-wrap gap-1.5">
              {value.expertise.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary"
                >
                  {t}
                  <button
                    type="button"
                    onClick={() => setValue((v) => ({ ...v, expertise: v.expertise.filter((x) => x !== t) }))}
                    aria-label={`Remove ${t}`}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
            <Input
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="Type an area and press Enter"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTag(tag);
                }
              }}
            />
            <div className="flex flex-wrap gap-1">
              {EXPERTISE_SUGGESTIONS.filter((s) => !value.expertise.includes(s))
                .slice(0, 14)
                .map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => addTag(s)}
                    className="rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground hover:border-primary/50 hover:text-primary"
                  >
                    + {s}
                  </button>
                ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mt-bio">Bio</Label>
            <Textarea
              id="mt-bio"
              rows={3}
              value={value.bio}
              onChange={(e) => setValue({ ...value, bio: e.target.value })}
              placeholder="Research interests, what they can help with"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mt-past">Past work</Label>
            <Textarea
              id="mt-past"
              rows={3}
              value={value.pastWork}
              onChange={(e) => setValue({ ...value, pastWork: e.target.value })}
              placeholder="Projects, patents, startups, industry experience"
            />
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <div className="space-y-1.5">
              <Label htmlFor="mt-cap">Startups at a time</Label>
              <Input
                id="mt-cap"
                type="number"
                min={1}
                max={20}
                className="w-24"
                value={value.capacity}
                onChange={(e) => setValue({ ...value, capacity: Number(e.target.value) })}
              />
            </div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <Switch checked={value.available} onCheckedChange={(available) => setValue({ ...value, available })} />{" "}
              Taking new startups
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            Mentor profiles are shown only to incubated startups. The mentor answers requests from the account with this
            email.
          </p>
          {error && <p className="text-sm font-medium text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" size={16} />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminMentorsPage() {
  const queryClient = useQueryClient();
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<MentorView | null>(null);
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "mentors", showArchived],
    queryFn: () => mentorsAPI.list(showArchived),
  });
  const archive = useMutation({
    mutationFn: (m: MentorView) => mentorsAPI.update(m.id, { archived: !m.archived }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "mentors"] }),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <GraduationCap /> Mentors
          </h1>
          <p className="text-sm text-muted-foreground">
            Faculty who mentor incubated startups. Startups see AI-matched suggestions from this list.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={showArchived} onCheckedChange={setShowArchived} /> Show archived
          </label>
          <Button
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus size={16} /> Add mentor
          </Button>
        </div>
      </div>
      {isLoading ? (
        <Loader2 className="mx-auto mt-10 animate-spin text-primary" />
      ) : (data?.mentors.length ?? 0) === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card py-14 text-center text-muted-foreground">
          No mentors yet. Add the faculty who would like to mentor startups.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data!.mentors.map((m) => (
            <div
              key={m.id}
              className={cn("flex flex-col rounded-2xl border bg-card p-5 shadow-sm", m.archived && "opacity-60")}
            >
              <div className="flex items-start gap-3">
                <MentorAvatar mentor={m} size={52} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{m.name}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {m.designation}
                    {m.department ? `, ${m.department}` : ""}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {m.expertise.map((t) => (
                  <span key={t} className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium">
                    {t}
                  </span>
                ))}
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-4 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">
                  {m.activeStartups}/{m.capacity} startups
                </span>
                <span className={m.available ? "text-emerald-600" : ""}>
                  {m.available ? "Available" : "Not available"}
                </span>
                <span
                  className="inline-flex items-center gap-1"
                  title={m.linkedAccount ? "Has an account with this email" : "No account with this email yet"}
                >
                  {m.linkedAccount ? <UserCheck size={13} className="text-emerald-600" /> : <Link2 size={13} />}
                  {m.linkedAccount ? "Account linked" : "No account yet"}
                </span>
              </div>
              <div className="mt-3 flex gap-2 border-t pt-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditing(m);
                    setOpen(true);
                  }}
                >
                  <Pencil size={14} /> Edit
                </Button>
                <Button variant="ghost" size="sm" onClick={() => archive.mutate(m)}>
                  {m.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}{" "}
                  {m.archived ? "Restore" : "Archive"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <MentorDialog mentor={editing} open={open} onOpenChange={setOpen} />
    </div>
  );
}
