import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Calendar,
  User,
  Building,
  FileText,
  BookOpen,
  Video,
  Tag,
} from "lucide-react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import campusBg from "@/assets/campus-bg.jpg";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { resourcesAPI } from "@/features/resources/api";

const getYouTubeEmbedUrl = (url: string) => {
  if (!url) return null;
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
  const match = url.match(regExp);
  return match && match[2].length === 11 ? `https://www.youtube.com/embed/${match[2]}` : null;
};

const ResourceDetails = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [resource, setResource] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDetails = async () => {
      if (!id) return;
      try {
        const res = await resourcesAPI.getDetails(id);
        if (res && res.resource) {
          setResource(res.resource);
          // Track view
          resourcesAPI.trackView(id).catch(console.error);
        }
      } catch (err) {
        console.error("Failed to load resource details:", err);
        toast({ title: "Error", description: "Failed to load resource details.", variant: "destructive" });
        navigate("/resources");
      } finally {
        setLoading(false);
      }
    };

    fetchDetails();
  }, [id, navigate]);

  const handleDownload = async () => {
    if (!resource || !id) return;
    try {
      await resourcesAPI.trackDownload(id);
      window.open(resource.fileUrl, "_blank");
    } catch (e) {
      window.open(resource.fileUrl, "_blank");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground animate-pulse text-lg">Loading resource details...</p>
      </div>
    );
  }

  if (!resource) return null;

  const ytEmbedUrl = resource.videoUrl ? getYouTubeEmbedUrl(resource.videoUrl) : null;

  return (
    <div className="relative min-h-screen pt-[74px] flex flex-col justify-between">
      {/* Background Image Banner */}
      <div className="fixed inset-0 -z-10">
        <img src={campusBg} alt="" className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-background/70 backdrop-blur-[3px]" />
      </div>

      <Navbar />

      <div className="flex-grow max-w-4xl w-full mx-auto px-4 py-8 md:py-12">
        <button
          onClick={() => navigate("/resources")}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 transition-colors text-sm font-semibold"
        >
          <ArrowLeft size={16} /> Back to Library
        </button>

        {/* Main Resource Display card */}
        <div className="bg-card border border-border shadow-xl rounded-3xl overflow-hidden">
          {/* Header block */}
          <div className="p-6 md:p-10 border-b border-border pb-6 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20">
                {resource.category}
              </Badge>
              <Badge variant="outline" className="capitalize">
                {resource.type}
              </Badge>
            </div>

            <h1 className="text-2xl md:text-4xl font-extrabold text-foreground tracking-tight leading-tight">
              {resource.title}
            </h1>

            <p className="text-base md:text-lg text-muted-foreground leading-relaxed font-medium">
              {resource.shortDescription}
            </p>

            {/* Metadata (Author, Org, Date) */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-muted-foreground font-semibold">
              <span className="flex items-center gap-1.5">
                <Calendar size={14} />
                {new Date(resource.createdAt).toLocaleDateString(undefined, {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </span>
              {resource.author && (
                <span className="flex items-center gap-1.5">
                  <User size={14} />
                  By: {resource.author}
                </span>
              )}
              {resource.organization && (
                <span className="flex items-center gap-1.5">
                  <Building size={14} />
                  Org: {resource.organization}
                </span>
              )}
            </div>
          </div>

          {/* Conditional Media Rendering Body */}
          <div className="p-6 md:p-10 space-y-8">
            {/* If Video Type: Embed iframe or video link */}
            {resource.type === "Video" && (
              <div className="space-y-4">
                {ytEmbedUrl ? (
                  <div className="aspect-video w-full rounded-2xl overflow-hidden border border-border shadow-md">
                    <iframe
                      src={ytEmbedUrl}
                      title={resource.title}
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    ></iframe>
                  </div>
                ) : (
                  <div className="bg-muted p-6 rounded-2xl text-center border space-y-4">
                    <Video size={40} className="mx-auto text-primary" />
                    <p className="font-semibold text-sm">External Video Link Available</p>
                    <Button onClick={() => window.open(resource.videoUrl, "_blank")} className="gap-2">
                      Watch Video on Platform <ExternalLink size={14} />
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* If PDF / Document Type */}
            {(resource.type === "PDF" || resource.type === "Document") && (
              <div className="bg-[#edf6fa] border border-[#d4e9f3] p-6 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
                <div className="flex items-center gap-4 text-left">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20">
                    <FileText size={24} />
                  </div>
                  <div>
                    <h4 className="font-bold text-[#1b4353]">Downloadable Resource Available</h4>
                    <p className="text-xs text-[#1b4353]/70">
                      This guide/template is ready for offline reading or printing.
                    </p>
                  </div>
                </div>
                <Button
                  onClick={handleDownload}
                  className="gap-2 font-semibold w-full sm:w-auto shrink-0 py-6 px-6 rounded-xl shadow-md"
                >
                  <Download size={16} /> Download File
                </Button>
              </div>
            )}

            {/* If External Link Type */}
            {resource.type === "External Link" && (
              <div className="bg-[#edf6fa] border border-[#d4e9f3] p-6 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
                <div className="flex items-center gap-4 text-left">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20">
                    <ExternalLink size={24} />
                  </div>
                  <div>
                    <h4 className="font-bold text-[#1b4353]">External Resource Portal</h4>
                    <p className="text-xs text-[#1b4353]/70">
                      Visit the official portal to proceed with registration or compliance guidelines.
                    </p>
                  </div>
                </div>
                <Button
                  onClick={() => window.open(resource.externalUrl, "_blank")}
                  className="gap-2 font-semibold w-full sm:w-auto shrink-0 py-6 px-6 rounded-xl shadow-md"
                >
                  Visit Portal <ExternalLink size={16} />
                </Button>
              </div>
            )}

            {/* Full text / Guide article markup */}
            {resource.description && (
              <div className="space-y-4">
                <h3 className="text-lg font-bold text-foreground flex items-center gap-2 border-b pb-2">
                  <BookOpen size={18} className="text-primary" /> Full Article / Guide Content
                </h3>
                <div className="text-sm md:text-base leading-relaxed text-foreground/90 whitespace-pre-wrap font-normal">
                  {resource.description}
                </div>
              </div>
            )}

            {/* Tags section */}
            {resource.tags && resource.tags.length > 0 && (
              <div className="flex items-center flex-wrap gap-2 border-t pt-6">
                <span className="text-xs font-bold text-muted-foreground uppercase flex items-center gap-1.5 mr-2">
                  <Tag size={12} /> Tags:
                </span>
                {resource.tags.map((tag: string, idx: number) => (
                  <Badge key={idx} variant="secondary" className="text-xs px-2.5 py-0.5 rounded-lg">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default ResourceDetails;
