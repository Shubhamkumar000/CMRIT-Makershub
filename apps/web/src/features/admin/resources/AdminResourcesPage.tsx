import { RESOURCE_CATEGORIES, type ResourceView } from "@makershub/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Eye, EyeOff, ExternalLink, Pencil, Plus, Search, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resourcesAPI } from "@/features/resources/api";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

const toInput = (r: ResourceView) => {
  const { id: _id, views: _v, downloads: _d, createdAt: _c, updatedAt: _u, ...input } = r;
  return input;
};

export default function AdminResourcesPage() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const status =
    params.get("status") === "Draft" ? "Draft" : params.get("status") === "Published" ? "Published" : undefined;
  const category = (RESOURCE_CATEGORIES as readonly string[]).includes(params.get("category") ?? "")
    ? (params.get("category") as (typeof RESOURCE_CATEGORIES)[number])
    : undefined;
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim(), 300);
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "resources", status, category, q],
    queryFn: () => resourcesAPI.adminList({ status, category, q: q || undefined }),
    placeholderData: keepPreviousData,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin", "resources"] });
  const toggle = useMutation({
    mutationFn: (r: ResourceView) =>
      resourcesAPI.update(r.id, { ...toInput(r), status: r.status === "Published" ? "Draft" : "Published" }),
    onSuccess: refresh,
  });
  const feature = useMutation({
    mutationFn: (r: ResourceView) => resourcesAPI.update(r.id, { ...toInput(r), featured: !r.featured }),
    onSuccess: refresh,
  });
  const remove = useMutation({ mutationFn: (r: ResourceView) => resourcesAPI.remove(r.id), onSuccess: refresh });
  const setParam = (key: string, value?: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <BookOpen /> Resources
          </h1>
          <p className="text-sm text-muted-foreground">
            Articles, guides, templates and links for everyone. Published ones are public; drafts are only here.
          </p>
        </div>
        <Button asChild>
          <Link to="/admin/resources/new">
            <Plus size={16} /> New resource
          </Link>
        </Button>
      </div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[undefined, "Published", "Draft"].map((s) => (
            <button
              key={s ?? "all"}
              onClick={() => setParam("status", s)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-medium",
                status === s ? "border-primary bg-primary text-primary-foreground" : "bg-card",
              )}
            >
              {s === "Published" ? "Public" : s === "Draft" ? "Drafts" : "All"}{" "}
              <span className="opacity-70">
                {s ? (data?.statusCounts[s] ?? 0) : Object.values(data?.statusCounts ?? {}).reduce((a, n) => a + n, 0)}
              </span>
            </button>
          ))}
          <select
            value={category ?? ""}
            onChange={(e) => setParam("category", e.target.value || undefined)}
            className="h-9 rounded-full border bg-card px-3 text-sm"
          >
            <option value="">All categories</option>
            {RESOURCE_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="relative lg:w-72">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
      {isLoading ? (
        <p className="py-10 text-center text-muted-foreground">Loading…</p>
      ) : (data?.resources.length ?? 0) === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card py-14 text-center text-muted-foreground">
          No resources here yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <ul className="divide-y">
            {data!.resources.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/admin/resources/${r.id}`} className="truncate font-semibold hover:text-primary">
                      {r.title}
                    </Link>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-bold",
                        r.status === "Published" ? "bg-emerald-100 text-emerald-800" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {r.status === "Published" ? "Public" : "Draft"}
                    </span>
                    {r.featured && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                        Featured
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {r.category} · {r.type} · {r.views} views · updated {timeAgo(r.updatedAt)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  {r.status === "Published" && (
                    <Button asChild variant="ghost" size="icon" title="View">
                      <Link to={`/resources/${r.id}`} target="_blank">
                        <ExternalLink size={16} />
                      </Link>
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    title={r.featured ? "Remove from featured" : "Feature"}
                    onClick={() => feature.mutate(r)}
                  >
                    <Star size={16} className={r.featured ? "fill-amber-400 text-amber-500" : ""} />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => toggle.mutate(r)}>
                    {r.status === "Published" ? <EyeOff size={15} /> : <Eye size={15} />}{" "}
                    {r.status === "Published" ? "Take down" : "Publish"}
                  </Button>
                  <Button asChild variant="ghost" size="icon" title="Edit">
                    <Link to={`/admin/resources/${r.id}`}>
                      <Pencil size={16} />
                    </Link>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Delete"
                    onClick={() => window.confirm(`Delete "${r.title}" for good?`) && remove.mutate(r)}
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
