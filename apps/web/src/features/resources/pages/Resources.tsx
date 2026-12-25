import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, BookOpen, ExternalLink, Download, Video, FileText, LayoutGrid, Star, ArrowRight, HelpCircle } from "lucide-react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import campusBg from "@/assets/campus-bg.jpg";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { resourcesAPI } from "@/features/resources/api";

const categoryFilters = [
  { id: "all", label: "All" },
  { id: "MSME", label: "MSME" },
  { id: "Startup", label: "Startup" },
  { id: "Funding", label: "Funding" },
  { id: "Technical", label: "Technical" },
  { id: "Makerspace", label: "Makerspace" },
  { id: "Templates", label: "Templates" },
  { id: "Learning", label: "Learning" },
  { id: "Government", label: "Government" }
];

const typeFilters = [
  { id: "all", label: "All Types" },
  { id: "PDF", label: "PDF" },
  { id: "Document", label: "Document" },
  { id: "Video", label: "Video" },
  { id: "External Link", label: "External Link" },
  { id: "Guide", label: "Guide" },
  { id: "Template", label: "Template" }
];

const typeIcons = {
  PDF: Download,
  Document: FileText,
  Video: Video,
  "External Link": ExternalLink,
  Guide: BookOpen,
  Template: LayoutGrid
};

const Resources = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  
  // Resources lists
  const [allResources, setAllResources] = useState<any[]>([]);
  const [featuredResources, setFeaturedResources] = useState<any[]>([]);

  // Search & filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [activeType, setActiveType] = useState("all");

  // Load more pagination
  const [visibleCount, setVisibleCount] = useState(6);

  const fetchResources = async () => {
    setLoading(true);
    try {
      // 1. Fetch featured resources
      const featuredRes = await resourcesAPI.getAll({ featured: "true" });
      if (featuredRes && featuredRes.resources) {
        setFeaturedResources(featuredRes.resources);
      }

      // 2. Fetch all resources based on active filters
      const allRes = await resourcesAPI.getAll({
        search: searchQuery,
        category: activeCategory === "all" ? "" : activeCategory,
        type: activeType === "all" ? "" : activeType
      });
      if (allRes && allRes.resources) {
        setAllResources(allRes.resources);
      }
    } catch (error) {
      console.error("Failed to load resource library:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Fetch initial data, debounce search if typing
    const delayDebounceFn = setTimeout(() => {
      fetchResources();
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery, activeCategory, activeType]);

  const handleDownload = async (resourceId: string, fileUrl: string) => {
    try {
      await resourcesAPI.trackDownload(resourceId);
      window.open(fileUrl, "_blank");
    } catch (e) {
      console.error(e);
      window.open(fileUrl, "_blank");
    }
  };

  const handleViewDetails = async (resourceId: string) => {
    try {
      await resourcesAPI.trackView(resourceId);
    } catch (e) {
      console.log(e);
    }
    navigate(`/resources/${resourceId}`);
  };

  return (
    <div className="relative min-h-screen pt-[74px]">
      {/* Background Image Banner */}
      <div className="fixed inset-0 -z-10">
        <img src={campusBg} alt="" className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-background/70 backdrop-blur-[3px]" />
      </div>

      <Navbar />

      {/* Hero Section */}
      <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16 text-center">
        <div className="max-w-2xl mx-auto space-y-4">
          <h1 className="text-4xl md:text-5xl font-extrabold text-foreground tracking-tight">Resources</h1>
          <p className="text-base md:text-lg text-muted-foreground font-medium leading-relaxed">
            Knowledge, tools and guides to help students, entrepreneurs, startups and MSMEs build, innovate and grow.
          </p>
        </div>
      </div>

      {/* Main Content Hub */}
      <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-8 pb-20 space-y-12">
        
        {/* Search, Categories, and Type Selector Panel */}
        <div className="bg-card/40 border border-border shadow-md rounded-3xl p-6 md:p-8 space-y-6 backdrop-blur-sm">
          
          {/* Search bar */}
          <div className="relative max-w-lg mx-auto">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" size={20} />
            <Input
              placeholder="Search resources by title, description or tags..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-11 py-6 bg-background/80 rounded-xl"
            />
          </div>

          {/* Category Filter Pills */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider block text-center md:text-left">
              Filter by Category
            </span>
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
              {categoryFilters.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => {
                    setActiveCategory(cat.id);
                    setVisibleCount(6);
                  }}
                  className={`px-4 py-2 text-xs font-bold rounded-xl border transition-all duration-200 ${
                    activeCategory === cat.id
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-background/50 border-border text-foreground hover:bg-background"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Resource Type Tabs */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider block text-center md:text-left">
              Resource Type
            </span>
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 border-t border-border/60 pt-4">
              {typeFilters.map((type) => (
                <button
                  key={type.id}
                  onClick={() => {
                    setActiveType(type.id);
                    setVisibleCount(6);
                  }}
                  className={`px-4.5 py-2 text-xs font-bold rounded-lg transition-colors ${
                    activeType === type.id
                      ? "bg-primary/10 text-primary border border-primary/20"
                      : "bg-transparent border border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {type.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Featured Section (Hide if empty or filters active) */}
        {featuredResources.length > 0 && searchQuery === "" && activeCategory === "all" && activeType === "all" && (
          <div className="space-y-6">
            <h2 className="text-2xl font-extrabold text-foreground flex items-center gap-2">
              <Star className="text-yellow-500 fill-yellow-500 animate-pulse" size={22} /> Featured Resources
            </h2>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {featuredResources.slice(0, 3).map((res) => {
                const Icon = typeIcons[res.type as keyof typeof typeIcons] || HelpCircle;
                return (
                  <div
                    key={res._id}
                    className="bg-primary/5 border border-primary/15 rounded-2xl p-6 flex flex-col justify-between shadow-lg relative hover:shadow-xl hover:bg-primary/10 transition-all duration-300"
                  >
                    <div className="space-y-3">
                      <div className="flex justify-between items-start gap-2">
                        <Badge className="bg-yellow-500/15 text-yellow-700 border-yellow-300 font-bold border rounded-lg text-[10px] px-2 py-0.5 uppercase tracking-wide gap-1">
                          ★ Featured
                        </Badge>
                        <Badge variant="secondary" className="text-[10px] uppercase font-bold rounded-lg">
                          {res.type}
                        </Badge>
                      </div>
                      <h3 className="font-extrabold text-lg text-foreground leading-snug line-clamp-1">{res.title}</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3">{res.shortDescription}</p>
                    </div>

                    <div className="flex items-center justify-between border-t border-primary/10 pt-4 mt-5">
                      <span className="text-[10px] font-bold text-muted-foreground uppercase">{res.category}</span>
                      
                      {res.type === "PDF" || res.type === "Document" ? (
                        <Button
                          size="sm"
                          onClick={() => handleDownload(res._id, res.fileUrl)}
                          className="gap-1.5 rounded-lg text-xs font-semibold"
                        >
                          <Download size={14} /> Download
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => handleViewDetails(res._id)}
                          className="gap-1.5 rounded-lg text-xs font-semibold"
                        >
                          View Resource <ArrowRight size={14} />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* All Resources Section */}
        <div className="space-y-6">
          <h2 className="text-2xl font-extrabold text-foreground">
            {searchQuery || activeCategory !== "all" || activeType !== "all" ? "Search Results" : "All Resources"}
          </h2>

          {loading ? (
            <p className="text-center text-muted-foreground py-20 animate-pulse text-lg font-medium">
              Loading library resources...
            </p>
          ) : allResources.length === 0 ? (
            <div className="text-center py-20 bg-card/50 border border-border rounded-3xl p-8 space-y-2">
              <HelpCircle className="mx-auto text-muted-foreground/30" size={48} />
              <p className="font-bold text-lg text-foreground">No resources found</p>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                We couldn't find anything matching your filters. Try changing your search query or selecting a different category.
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {allResources.slice(0, visibleCount).map((res) => {
                  const Icon = typeIcons[res.type as keyof typeof typeIcons] || HelpCircle;
                  return (
                    <div
                      key={res._id}
                      className="bg-card/75 border border-border rounded-2xl p-6 flex flex-col justify-between shadow hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300"
                    >
                      <div className="space-y-3.5">
                        <div className="flex items-center justify-between">
                          <Badge variant="outline" className="text-[10px] font-bold uppercase rounded-lg">
                            {res.category}
                          </Badge>
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            <Icon size={14} />
                            <span className="text-[10px] uppercase font-bold">{res.type}</span>
                          </div>
                        </div>

                        <h3 className="font-bold text-foreground text-lg leading-snug line-clamp-2">{res.title}</h3>
                        <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3">{res.shortDescription}</p>
                      </div>

                      <div className="flex items-center justify-between border-t border-border/60 pt-4 mt-5">
                        <span className="text-[10px] font-medium text-muted-foreground">
                          {new Date(res.createdAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                        </span>
                        
                        {res.type === "PDF" || res.type === "Document" ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDownload(res._id, res.fileUrl)}
                            className="gap-1.5 rounded-lg text-xs font-semibold hover:bg-primary hover:text-primary-foreground hover:border-primary"
                          >
                            <Download size={14} /> Download
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleViewDetails(res._id)}
                            className="gap-1.5 rounded-lg text-xs font-semibold hover:bg-primary hover:text-primary-foreground hover:border-primary"
                          >
                            View Resource <ArrowRight size={14} />
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Load More Button */}
              {allResources.length > visibleCount && (
                <div className="flex justify-center pt-4">
                  <Button
                    onClick={() => setVisibleCount((prev) => prev + 6)}
                    variant="secondary"
                    className="px-8 py-5 rounded-xl font-bold"
                  >
                    Load More Resources
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default Resources;
