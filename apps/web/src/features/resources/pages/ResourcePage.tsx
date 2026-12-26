import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, ExternalLink, Loader2, PlayCircle } from "lucide-react";
import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { RichText } from "@/components/common/RichText";
import Footer from "@/components/layout/Footer";
import Navbar from "@/components/layout/Navbar";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { imageUrl } from "@/lib/media";
import { resourcesAPI } from "../api";
import { CATEGORY_ICONS } from "../icons";
import { useBack } from "@/hooks/useBack";

// YouTube links play inline; anything else opens in a new tab.
const youtubeEmbed = (url: string) => {
  const id = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/)?.[1];
  return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
};

// One resource, as an article (/resources/:id).
export default function ResourcePage() {
  const { id = "" } = useParams();
  const goBack = useBack("/resources");
  const {
    data: resource,
    isLoading,
    isError,
  } = useQuery({ queryKey: ["resource", id], queryFn: () => resourcesAPI.get(id), retry: false });

  useEffect(() => {
    if (resource) void resourcesAPI.trackView(resource.id).catch(() => undefined);
  }, [resource?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-primary" size={32} />
      </div>
    );
  }
  if (isError || !resource) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="flex flex-col items-center gap-3 pt-40 text-center">
          <h1 className="text-2xl font-bold">Resource not found</h1>
          <Button asChild>
            <Link to="/resources">All resources</Link>
          </Button>
        </div>
      </div>
    );
  }

  const Icon = CATEGORY_ICONS[resource.category];
  const embed = resource.videoUrl ? youtubeEmbed(resource.videoUrl) : null;
  return (
    <div className="min-h-screen bg-muted/30">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 pb-20 pt-24 sm:pt-28">
        <button
          onClick={goBack}
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft size={16} /> Resources
        </button>
        <article className="overflow-hidden rounded-3xl border bg-card shadow-sm">
          {resource.thumbnail && (
            <img src={imageUrl(resource.thumbnail, 1400)} alt="" className="aspect-[2/1] w-full object-cover" />
          )}
          <div className="p-6 sm:p-10">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-primary">
              {Icon && <Icon size={15} />} {resource.category} · {resource.type}
            </p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{resource.title}</h1>
            <p className="mt-3 text-lg text-muted-foreground">{resource.shortDescription}</p>
            <p className="mt-4 text-xs text-muted-foreground">
              {[resource.author, resource.organization].filter(Boolean).join(" · ")}
              {resource.author || resource.organization ? " · " : ""}Updated {formatDate(resource.updatedAt)}
            </p>
            {(resource.fileUrl || resource.externalUrl || (resource.videoUrl && !embed)) && (
              <div className="mt-6 flex flex-wrap gap-2">
                {resource.fileUrl && (
                  <Button asChild onClick={() => void resourcesAPI.trackDownload(resource.id).catch(() => undefined)}>
                    <a href={resource.fileUrl} target="_blank" rel="noreferrer">
                      <Download size={16} /> Download
                    </a>
                  </Button>
                )}
                {resource.externalUrl && (
                  <Button asChild variant="outline">
                    <a href={resource.externalUrl} target="_blank" rel="noreferrer">
                      <ExternalLink size={16} /> Open link
                    </a>
                  </Button>
                )}
                {resource.videoUrl && !embed && (
                  <Button asChild variant="outline">
                    <a href={resource.videoUrl} target="_blank" rel="noreferrer">
                      <PlayCircle size={16} /> Watch video
                    </a>
                  </Button>
                )}
              </div>
            )}
            {embed && (
              <div className="mt-6 aspect-video overflow-hidden rounded-2xl border">
                <iframe src={embed} title={resource.title} className="h-full w-full" allowFullScreen loading="lazy" />
              </div>
            )}
            {resource.description && <RichText text={resource.description} className="mt-8 text-[17px]" />}
            {resource.tags.length > 0 && (
              <div className="mt-8 flex flex-wrap gap-2 border-t pt-5">
                {resource.tags.map((t) => (
                  <span key={t} className="rounded-full bg-muted px-3 py-1 text-xs font-medium">
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>
        </article>
      </main>
      <Footer />
    </div>
  );
}
