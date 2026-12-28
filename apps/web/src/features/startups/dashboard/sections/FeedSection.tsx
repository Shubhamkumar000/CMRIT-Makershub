import {
  feedReadinessProblems,
  MAX_EXTRA_SECTIONS,
  MAX_PROFILE_LINKS,
  MAX_STARTUP_MEDIA,
  STARTUP_STAGES,
  startupProfileSchema,
  type MediaItem,
  type StartupProfile,
  type StartupStage,
} from "@makershub/shared";
import { useMutation } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  ImagePlus,
  Loader2,
  MessageCircle,
  Plus,
  Save,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { uploadsAPI, videoProblem } from "@/features/uploads/api";
import { errorMessage } from "@/lib/format";
import { imageUrl, posterUrl } from "@/lib/media";
import { cn } from "@/lib/utils";
import { startupsAPI } from "../../api";
import { MediaCarousel } from "../../feed/MediaCarousel";
import { can, useStartup } from "../context";
import { Panel, SectionHeader } from "./common";

// --- Media ------------------------------------------------------------------------------------------------------

function MediaManager({ media, onChange }: { media: MediaItem[]; onChange: (media: MediaItem[]) => void }) {
  const { ref } = useStartup();
  const videoInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const full = media.length >= MAX_STARTUP_MEDIA;

  const addVideo = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const problem = await videoProblem(file);
    if (problem) return setError(problem);
    setProgress(0);
    try {
      const video = await uploadsAPI.uploadVideo(ref, file, setProgress);
      const item: MediaItem = { kind: "video", url: video.url, posterUrl: video.posterUrl, duration: video.duration };
      // The first video becomes the first slide (the pitch).
      onChange(media[0]?.kind === "video" ? [...media, item] : [item, ...media]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setProgress(null);
      if (videoInput.current) videoInput.current.value = "";
    }
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    setProgress(0);
    try {
      const picked = Array.from(files).slice(0, MAX_STARTUP_MEDIA - media.length);
      const added: MediaItem[] = [];
      for (const [i, file] of picked.entries()) {
        added.push({ kind: "image", url: (await uploadsAPI.uploadImage(file)).url, posterUrl: "", duration: null });
        setProgress(Math.round(((i + 1) / picked.length) * 100));
      }
      onChange([...media, ...added]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setProgress(null);
      if (photoInput.current) photoInput.current.value = "";
    }
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= media.length) return;
    const next = [...media];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
        {media.map((item, i) => (
          <div
            key={`${item.url}-${i}`}
            className={cn(
              "group relative aspect-[3/4] overflow-hidden rounded-xl border bg-slate-900",
              i === 0 && "ring-2 ring-primary ring-offset-2",
            )}
          >
            <img
              src={item.kind === "video" ? posterUrl(item.url, item.posterUrl) : imageUrl(item.url, 300)}
              alt=""
              className="h-full w-full object-cover"
            />
            {item.kind === "video" && (
              <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">
                <Film size={10} /> {item.duration ? `${item.duration}s` : "Video"}
              </span>
            )}
            {i === 0 && (
              <span className="absolute inset-x-0 bottom-0 bg-primary py-0.5 text-center text-[10px] font-bold uppercase text-primary-foreground">
                First slide
              </span>
            )}
            <div className="absolute inset-0 flex items-center justify-center gap-1 bg-black/50 transition md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
              <button
                type="button"
                onClick={() => move(i, i - 1)}
                disabled={i === 0}
                className="rounded-full bg-white/90 p-1.5 text-slate-900 disabled:opacity-30"
                aria-label="Move earlier"
              >
                <ArrowLeft size={14} />
              </button>
              <button
                type="button"
                onClick={() => onChange(media.filter((_, j) => j !== i))}
                className="rounded-full bg-white/90 p-1.5 text-rose-600"
                aria-label="Remove"
              >
                <Trash2 size={14} />
              </button>
              <button
                type="button"
                onClick={() => move(i, i + 1)}
                disabled={i === media.length - 1}
                className="rounded-full bg-white/90 p-1.5 text-slate-900 disabled:opacity-30"
                aria-label="Move later"
              >
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        ))}
        {!full && (
          <>
            <button
              type="button"
              disabled={progress !== null}
              onClick={() => videoInput.current?.click()}
              className="flex aspect-[3/4] flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 p-2 text-center text-xs font-semibold text-primary hover:bg-primary/10"
            >
              <Film size={22} />
              {media[0]?.kind === "video" ? "Add video" : "Add pitch video"}
            </button>
            <button
              type="button"
              disabled={progress !== null}
              onClick={() => photoInput.current?.click()}
              className="flex aspect-[3/4] flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-2 text-xs font-semibold text-muted-foreground hover:border-primary/50 hover:text-primary"
            >
              <ImagePlus size={22} />
              Add photos
            </button>
          </>
        )}
      </div>
      {progress !== null && (
        <div className="flex items-center gap-3 text-sm">
          <Loader2 className="animate-spin text-primary" size={16} />
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
          </div>
          <span className="w-10 text-right tabular-nums text-muted-foreground">{progress}%</span>
        </div>
      )}
      {error && <p className="text-sm font-medium text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">
        Up to {MAX_STARTUP_MEDIA} photos and videos. Start with a short video (under 2 minutes) of you explaining your
        startup. Use the buttons on a tile to move or remove it.
      </p>
      <input ref={videoInput} type="file" accept="video/*" hidden onChange={(e) => addVideo(e.target.files?.[0])} />
      <input
        ref={photoInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => addPhotos(e.target.files)}
      />
    </div>
  );
}

// --- Preview (as it appears on a phone) -----------------------------------------------------------------------------

function PhonePreview({ profile, founder }: { profile: StartupProfile; founder: { name: string; tag: string } }) {
  return (
    <div className="mx-auto w-full max-w-[300px] rounded-[2.4rem] border-[10px] border-slate-900 bg-slate-900 shadow-2xl">
      <div className="flex aspect-[9/18] flex-col overflow-hidden rounded-[1.7rem] bg-black">
        <MediaCarousel
          media={profile.media}
          active={false}
          fit="contain"
          label="Preview"
          className="min-h-0 flex-[3]"
        />
        <div className="flex flex-1 flex-col justify-between bg-white p-3 text-slate-900">
          <div>
            <p className="truncate text-base font-extrabold">{profile.name || "Your startup"}</p>
            <p className="line-clamp-1 text-xs text-slate-500">{profile.tagline || "Your tagline"}</p>
            <p className="mt-1 truncate text-[11px]">
              <span className="font-semibold">{founder.name}</span>{" "}
              <span className="rounded-full bg-sky-100 px-1.5 py-px text-[9px] font-bold text-sky-800">
                {founder.tag}
              </span>
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 rounded-full border bg-slate-50 px-2.5 py-1.5 text-[10px] text-slate-400">
              <MessageCircle size={11} /> Say something to the founder…
            </div>
            <div className="flex justify-end">
              <span className="rounded-full bg-slate-900 px-2.5 py-1 text-[10px] font-semibold text-white">
                Take a look →
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Status and moderation ------------------------------------------------------------------------------------------

function FeedStatus({ dirty }: { dirty: boolean }) {
  const { startup, ref, role, setStartup } = useStartup();
  const rights = can(role);
  const [reason, setReason] = useState("");
  const feed = startup.feed;
  const problems = feedReadinessProblems(startup.profile);
  const submit = useMutation({
    mutationFn: () => startupsAPI.submitFeed(ref),
    onSuccess: ({ startup: s }) => setStartup(s),
  });
  const visibility = useMutation({
    mutationFn: (visible: boolean) => startupsAPI.setFeedVisibility(ref, visible),
    onSuccess: ({ startup: s }) => setStartup(s),
  });
  const moderate = useMutation({
    mutationFn: (input: Parameters<typeof startupsAPI.moderateFeed>[1]) => startupsAPI.moderateFeed(ref, input),
    onSuccess: ({ startup: s }) => {
      setReason("");
      setStartup(s);
    },
  });
  const live = feed.status === "live" && !feed.adminHidden && !feed.founderHidden;

  const tone = live
    ? "border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30"
    : feed.status === "pending"
      ? "border-amber-200 bg-amber-50 dark:bg-amber-950/30"
      : feed.status === "rejected" || feed.adminHidden
        ? "border-rose-200 bg-rose-50 dark:bg-rose-950/30"
        : "bg-card";
  const Icon = live
    ? CheckCircle2
    : feed.status === "pending"
      ? Clock
      : feed.status === "rejected" || feed.adminHidden
        ? XCircle
        : Eye;

  return (
    <Panel className={cn("space-y-3", tone)}>
      <div className="flex items-start gap-3">
        <Icon size={22} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">
            {live
              ? "Live on the startup feed"
              : feed.adminHidden
                ? "Taken off the feed by the incubation centre"
                : feed.status === "live"
                  ? "Hidden from the feed"
                  : feed.status === "pending"
                    ? "Waiting for the incubation centre's approval"
                    : feed.status === "rejected"
                      ? "Changes needed"
                      : "Not on the feed yet"}
          </p>
          <p className="text-sm text-muted-foreground">
            {feed.adminHidden
              ? feed.adminHiddenReason
              : feed.status === "rejected"
                ? feed.rejectionReason
                : feed.status === "pending"
                  ? "You can keep editing; the admin sees your latest version."
                  : feed.status === "draft"
                    ? "Build your profile, then send it for approval. After the first approval, changes go live straight away."
                    : live
                      ? "Changes you save appear on the feed straight away."
                      : "Your team hid it for now."}
          </p>
        </div>
      </div>

      {rights.isTeam && (feed.status === "draft" || feed.status === "rejected") && (
        <div className="space-y-2">
          {problems.length > 0 && (
            <ul className="space-y-1 text-sm">
              {problems.map((p) => (
                <li key={p} className="flex gap-2 text-amber-800 dark:text-amber-200">
                  <span>•</span> {p}
                </li>
              ))}
            </ul>
          )}
          <Button onClick={() => submit.mutate()} disabled={problems.length > 0 || dirty || submit.isPending}>
            {submit.isPending ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />} Send for approval
          </Button>
          {dirty && <p className="text-xs text-muted-foreground">Save your changes first.</p>}
          {submit.isError && <p className="text-sm text-destructive">{errorMessage(submit.error)}</p>}
        </div>
      )}

      {rights.isTeam && feed.status === "live" && !feed.adminHidden && (
        <div className="flex flex-wrap gap-2">
          {live && (
            <Button asChild variant="outline" size="sm">
              <Link to={`/startups/${startup.slug}`} target="_blank">
                <ExternalLink size={14} /> View public page
              </Link>
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => visibility.mutate(feed.founderHidden)}>
            {feed.founderHidden ? <Eye size={14} /> : <EyeOff size={14} />}{" "}
            {feed.founderHidden ? "Show on the feed" : "Hide for now"}
          </Button>
        </div>
      )}

      {rights.isAdmin && (
        <div className="space-y-2 border-t pt-3">
          {feed.status === "pending" && (
            <Button
              onClick={() => moderate.mutate({ action: "approve" })}
              disabled={moderate.isPending}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              <CheckCircle2 size={16} /> Approve
            </Button>
          )}
          {(feed.status === "pending" || (feed.status === "live" && !feed.adminHidden)) && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={feed.status === "pending" ? "What should they change?" : "Why hide it?"}
              />
              <Button
                variant="outline"
                disabled={reason.trim().length < 3 || moderate.isPending}
                onClick={() =>
                  moderate.mutate(feed.status === "pending" ? { action: "reject", reason } : { action: "hide", reason })
                }
              >
                {feed.status === "pending" ? "Ask for changes" : "Hide from feed"}
              </Button>
            </div>
          )}
          {feed.adminHidden && (
            <Button variant="outline" onClick={() => moderate.mutate({ action: "unhide" })}>
              <Eye size={16} /> Put back on the feed
            </Button>
          )}
          {moderate.isError && <p className="text-sm text-destructive">{errorMessage(moderate.error)}</p>}
        </div>
      )}
    </Panel>
  );
}

// --- The section ------------------------------------------------------------------------------------------------

export function FeedSection() {
  const { startup, ref, role, setStartup } = useStartup();
  const editable = can(role).editProfile && startup.status !== "discontinued";
  const [profile, setProfile] = useState<StartupProfile>(startup.profile);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setProfile(startup.profile), [startup.profile]);
  const dirty = useMemo(() => JSON.stringify(profile) !== JSON.stringify(startup.profile), [profile, startup.profile]);
  const set = <K extends keyof StartupProfile>(key: K, value: StartupProfile[K]) =>
    setProfile((p) => ({ ...p, [key]: value }));
  const logoInput = useRef<HTMLInputElement>(null);

  const save = useMutation({
    mutationFn: () => {
      const parsed = startupProfileSchema.safeParse(profile);
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the form");
      return startupsAPI.saveProfile(ref, parsed.data);
    },
    onSuccess: ({ startup: s }) => {
      setError(null);
      setStartup(s);
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const founder = { name: startup.founderName, tag: startup.founderTag };
  const text = (key: "tagline" | "sector" | "website" | "name", label: string, placeholder = "") => (
    <div className="space-y-1.5">
      <Label htmlFor={`p-${key}`}>{label}</Label>
      <Input
        id={`p-${key}`}
        value={profile[key]}
        placeholder={placeholder}
        disabled={!editable}
        onChange={(e) => set(key, e.target.value)}
      />
    </div>
  );
  const area = (key: "about" | "problem" | "solution", label: string, placeholder: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`p-${key}`}>{label}</Label>
      <Textarea
        id={`p-${key}`}
        rows={4}
        value={profile[key]}
        placeholder={placeholder}
        disabled={!editable}
        onChange={(e) => set(key, e.target.value)}
      />
    </div>
  );

  return (
    <div className="pb-20">
      <SectionHeader
        title={role === "admin" ? "On the feed" : "Your startup on our feed"}
        description={
          role === "admin"
            ? "How this startup appears on the public feed and its own page. The team edits it and sends it to you for approval."
            : "How your startup appears on the public feed and its own page. We started it from your application; make it yours."
        }
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <FeedStatus dirty={dirty} />
          <Panel>
            <h2 className="mb-3 font-bold">Photos and videos</h2>
            {editable ? (
              <MediaManager media={profile.media} onChange={(media) => set("media", media)} />
            ) : (
              <p className="text-sm text-muted-foreground">{profile.media.length} items.</p>
            )}
          </Panel>
          <Panel className="space-y-4">
            <h2 className="font-bold">The basics</h2>
            <div className="flex items-center gap-4">
              {profile.logo ? (
                <img
                  src={imageUrl(profile.logo, 160)}
                  alt="Logo"
                  className="h-16 w-16 rounded-2xl border object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-dashed text-xs text-muted-foreground">
                  Logo
                </div>
              )}
              {editable && (
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => logoInput.current?.click()}>
                    {profile.logo ? "Change logo" : "Upload logo"}
                  </Button>
                  {profile.logo && (
                    <Button variant="ghost" size="sm" onClick={() => set("logo", "")}>
                      Remove
                    </Button>
                  )}
                </div>
              )}
              <input
                ref={logoInput}
                type="file"
                accept="image/*"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) set("logo", (await uploadsAPI.uploadImage(file)).url);
                }}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {text("name", "Startup name")}
              {text("tagline", "Tagline", "One line about what you do")}
              <div className="space-y-1.5">
                <Label htmlFor="p-stage">Stage</Label>
                <select
                  id="p-stage"
                  value={profile.stage}
                  disabled={!editable}
                  onChange={(e) => set("stage", e.target.value as StartupStage)}
                  className="h-10 w-full rounded-md border bg-background px-2 text-sm"
                >
                  {STARTUP_STAGES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              {text("sector", "Sector", "e.g. Agritech, Healthtech")}
              <div className="space-y-1.5">
                <Label htmlFor="p-founded">Founded</Label>
                <Input
                  id="p-founded"
                  type="month"
                  value={profile.foundedOn}
                  disabled={!editable}
                  onChange={(e) => set("foundedOn", e.target.value)}
                />
              </div>
              {text("website", "Website", "https://")}
            </div>
            {area("about", "About", "What you do, for whom, and why it matters")}
            {area("problem", "The problem", "What problem you solve")}
            {area("solution", "What you're building", "Your solution and where it stands today")}
          </Panel>

          <Panel className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">More about you</h2>
              {editable && profile.extraSections.length < MAX_EXTRA_SECTIONS && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => set("extraSections", [...profile.extraSections, { heading: "", body: "" }])}
                >
                  <Plus size={14} /> Add a section
                </Button>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              Add anything else: achievements, the team's story, awards, what you're looking for.
            </p>
            {profile.extraSections.map((section, i) => (
              <div key={i} className="space-y-2 rounded-xl border p-3">
                <div className="flex gap-2">
                  <Input
                    placeholder="Heading, e.g. Achievements"
                    value={section.heading}
                    disabled={!editable}
                    onChange={(e) =>
                      set(
                        "extraSections",
                        profile.extraSections.map((s, j) => (j === i ? { ...s, heading: e.target.value } : s)),
                      )
                    }
                  />
                  {editable && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        set(
                          "extraSections",
                          profile.extraSections.filter((_, j) => j !== i),
                        )
                      }
                      aria-label="Remove section"
                    >
                      <Trash2 size={16} />
                    </Button>
                  )}
                </div>
                <Textarea
                  rows={3}
                  value={section.body}
                  disabled={!editable}
                  onChange={(e) =>
                    set(
                      "extraSections",
                      profile.extraSections.map((s, j) => (j === i ? { ...s, body: e.target.value } : s)),
                    )
                  }
                />
              </div>
            ))}
            <div className="space-y-2 border-t pt-3">
              <div className="flex items-center justify-between">
                <Label>Links</Label>
                {editable && profile.links.length < MAX_PROFILE_LINKS && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => set("links", [...profile.links, { label: "", url: "" }])}
                  >
                    <Plus size={14} /> Add link
                  </Button>
                )}
              </div>
              {profile.links.map((link, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    placeholder="LinkedIn"
                    value={link.label}
                    disabled={!editable}
                    className="max-w-[10rem]"
                    onChange={(e) =>
                      set(
                        "links",
                        profile.links.map((l, j) => (j === i ? { ...l, label: e.target.value } : l)),
                      )
                    }
                  />
                  <Input
                    placeholder="https://"
                    value={link.url}
                    disabled={!editable}
                    onChange={(e) =>
                      set(
                        "links",
                        profile.links.map((l, j) => (j === i ? { ...l, url: e.target.value } : l)),
                      )
                    }
                  />
                  {editable && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        set(
                          "links",
                          profile.links.filter((_, j) => j !== i),
                        )
                      }
                      aria-label="Remove link"
                    >
                      <Trash2 size={16} />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <aside className="xl:sticky xl:top-8 xl:self-start">
          <p className="mb-3 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Preview
          </p>
          <PhonePreview profile={profile} founder={founder} />
        </aside>
      </div>

      {editable && dirty && (
        <div
          className={cn(
            "fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 px-4 py-3 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur",
            role !== "admin" ? "lg:left-[264px]" : "lg:left-[232px]",
          )}
        >
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <p className="truncate text-sm text-muted-foreground">
              {error ? <span className="font-medium text-destructive">{error}</span> : "You have unsaved changes."}
            </p>
            <div className="flex shrink-0 gap-2">
              <Button variant="ghost" onClick={() => setProfile(startup.profile)}>
                Discard
              </Button>
              <Button onClick={() => save.mutate()} disabled={save.isPending}>
                {save.isPending ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />} Save
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
