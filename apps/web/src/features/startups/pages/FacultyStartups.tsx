import { useEffect, useState } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import campusBg from "@/assets/campus-bg.jpg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { startupsAPI } from "@/features/startups/api";
import { Search, Globe, User, BookOpen, ExternalLink, HelpCircle, Lightbulb } from "lucide-react";

// Original static list fallback
const staticStartups = [
  {
    slNo: 1,
    startupName: "Space Tech Orbital Pvt Ltd",
    directors: ["Mr. Ashutosh Srivatsav"],
    nature: "Pvt Ltd",
    registration: ["U72100KA2021PTC144909"],
    address: "HRBR Layout, Kalyan Nagar, Bangalore",
    sector: "Aerospace",
    currentStage: "Incubated",
    shortDescription: "Providing orbital space research, nanosatellite systems and launcher assistance.",
  },
  {
    slNo: 2,
    startupName: "Tech Force",
    directors: ["Mr. P. Velraj Kumar"],
    nature: "Partnership",
    registration: ["UDYAM-KR-03-0152088"],
    address: "CMRIT ITPL Road, Kundalahalli, Bangalore",
    sector: "Defense",
    currentStage: "Live",
    shortDescription: "Hardware defense force components for regional and central defense equipment.",
  },
  {
    slNo: 3,
    startupName: "Agriharaa",
    directors: ["Mrs. Preeti Jacob"],
    nature: "Proprietorship",
    registration: ["PAN: ABWFA8672P"],
    address: "B Narayanapura, Bangalore",
    sector: "Agriculture",
    currentStage: "Prototype",
    shortDescription: "Smart IoT agricultural monitoring sensors to optimize crop yield and water usage.",
  },
  {
    slNo: 4,
    startupName: "REVOL2ROBO",
    directors: ["Mr. Sumit Kumar", "Dr. Viji"],
    nature: "Micro",
    registration: ["UDYAM-KR-03-0160297"],
    address: "CMRIT ITPL Road, Bangalore",
    sector: "Robotics",
    currentStage: "MVP",
    shortDescription: "Robotics automation kits for elementary education and schools.",
  },
  {
    slNo: 5,
    startupName: "Rayanam Learning Solutions",
    directors: ["Mrs. Gomathi T"],
    nature: "Micro",
    registration: ["UDYAM-KR-03-0160487"],
    address: "CMRIT ITPL Road, Bangalore",
    sector: "EdTech",
    currentStage: "Live",
    shortDescription: "E-learning courseware and customized modules for Engineering students.",
  },
];

const FacultyStartups = () => {
  const [startups, setStartups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [sectorFilter, setSectorFilter] = useState("all");

  // Detail Modal states
  const [selectedStartup, setSelectedStartup] = useState<any | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const fetchStartups = async () => {
    setLoading(true);
    try {
      const res = await startupsAPI.getPublicFaculty();
      if (res && res.startups && res.startups.length > 0) {
        // Normalize live database entries
        const normalized = res.startups.map((s: any) => ({
          id: s._id,
          startupName: s.publicProfile?.startupName || "Unnamed Startup",
          directors: s.publicProfile?.founder ? [s.publicProfile.founder] : ["Founder"],
          sector: s.publicProfile?.sector || "General",
          currentStage: s.publicProfile?.currentStage || "Incubated",
          shortDescription: s.publicProfile?.shortDescription || "CMRIT incubated startup project.",
          website: s.publicProfile?.website || "",
          logo: s.publicProfile?.logo || "",
          problem: s.publicProfile?.problem || "",
          solution: s.publicProfile?.solution || "",
          incubationInfo: s.publicProfile?.incubationInfo || "Incubated at CMRIT Makerspace.",
        }));
        setStartups(normalized);
      } else {
        // Fallback to static entries if DB is empty
        setStartups(staticStartups);
      }
    } catch (error) {
      console.error("Failed to fetch startups, falling back to static list", error);
      setStartups(staticStartups);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStartups();
  }, []);

  const handleOpenDetails = (startup: any) => {
    setSelectedStartup(startup);
    setDetailsOpen(true);
  };

  const sectors = ["all", ...new Set(startups.map((s) => s.sector.toLowerCase()))];

  const filteredStartups = startups.filter((s) => {
    const matchesSearch =
      s.startupName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.directors.some((d: string) => d.toLowerCase().includes(searchQuery.toLowerCase())) ||
      s.shortDescription.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSector = sectorFilter === "all" || s.sector.toLowerCase() === sectorFilter;
    return matchesSearch && matchesSector;
  });

  return (
    <div className="relative min-h-screen pt-[74px]">
      {/* Background Image Banner */}
      <div className="fixed inset-0 -z-10">
        <img src={campusBg} alt="" className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-background/70 backdrop-blur-[3px]" />
      </div>

      <Navbar />

      <main className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16 space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <h1 className="text-4xl md:text-5xl font-extrabold text-foreground tracking-tight">Faculty Startups</h1>
          <p className="text-base md:text-lg text-muted-foreground font-medium">
            Browse and connect with cutting-edge ventures founded by faculty members at CMR Institute of Technology.
          </p>
        </div>

        {/* Search and Filters */}
        <div className="bg-card/40 border border-border shadow-md rounded-3xl p-6 md:p-8 flex flex-col md:flex-row gap-4 items-center justify-between backdrop-blur-sm">
          <div className="relative w-full md:max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
            <Input
              placeholder="Search startups by name, founder or keyword..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-11 bg-background/80 rounded-xl py-5"
            />
          </div>

          <div className="flex gap-3 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
            {sectors.map((sec) => (
              <button
                key={sec}
                onClick={() => setSectorFilter(sec)}
                className={`px-5 py-2 text-xs font-bold rounded-full border capitalize transition shrink-0 ${
                  sectorFilter === sec
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "bg-background/80 border-border text-foreground hover:bg-background"
                }`}
              >
                {sec}
              </button>
            ))}
          </div>
        </div>

        {/* Directory Grid */}
        {loading ? (
          <p className="text-center text-muted-foreground py-20 animate-pulse text-lg font-medium">
            Loading faculty startups directory...
          </p>
        ) : filteredStartups.length === 0 ? (
          <div className="text-center py-20 bg-card/50 border border-border rounded-3xl p-8">
            <HelpCircle className="mx-auto text-muted-foreground/35 mb-2" size={48} />
            <p className="font-bold text-lg text-foreground">No startups match your search</p>
            <p className="text-sm text-muted-foreground">Try clearing your filters or changing your keyword.</p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredStartups.map((s, idx) => (
              <div
                key={s.id || idx}
                className="bg-card/90 border border-border rounded-2xl p-6 flex flex-col justify-between shadow hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="font-bold text-[10px] uppercase rounded-lg">
                      {s.sector}
                    </Badge>
                    <Badge className="text-[10px] font-bold uppercase rounded-lg bg-primary/10 text-primary border border-primary/20">
                      {s.currentStage}
                    </Badge>
                  </div>

                  <div className="flex items-start gap-4">
                    {s.logo ? (
                      <img
                        src={s.logo}
                        alt={s.startupName}
                        className="w-12 h-12 rounded-xl object-contain border bg-white"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center font-bold text-lg shrink-0">
                        {s.startupName.charAt(0)}
                      </div>
                    )}
                    <div>
                      <h3 className="font-bold text-foreground text-lg leading-snug line-clamp-1">{s.startupName}</h3>
                      <p className="text-xs text-muted-foreground font-semibold flex items-center gap-1 mt-1">
                        <User size={12} /> {s.directors.join(", ")}
                      </p>
                    </div>
                  </div>

                  <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3">{s.shortDescription}</p>
                </div>

                <div className="flex items-center justify-between border-t border-border/60 pt-4 mt-5">
                  {s.website ? (
                    <a
                      href={s.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-primary flex items-center gap-1 hover:underline"
                    >
                      <Globe size={14} /> Website
                    </a>
                  ) : (
                    <span className="text-xs text-muted-foreground font-medium">No site link</span>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenDetails(s)}
                    className="gap-1 rounded-lg text-xs font-semibold hover:bg-primary hover:text-primary-foreground hover:border-primary"
                  >
                    View Details
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Detail Modal Dialog */}
      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        {selectedStartup && (
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader className="border-b pb-4">
              <div className="flex items-center gap-3">
                {selectedStartup.logo ? (
                  <img
                    src={selectedStartup.logo}
                    alt={selectedStartup.startupName}
                    className="w-12 h-12 rounded-xl object-contain border bg-white"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center font-bold text-lg">
                    {selectedStartup.startupName.charAt(0)}
                  </div>
                )}
                <div>
                  <DialogTitle className="font-extrabold text-xl">{selectedStartup.startupName}</DialogTitle>
                  <p className="text-xs text-muted-foreground font-semibold mt-0.5">CMRIT Incubated Startup</p>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-5 py-4 text-sm">
              <div className="grid grid-cols-2 gap-4 bg-slate-50 border rounded-xl p-4 font-semibold text-xs text-slate-700">
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase block font-bold">Sector</span>
                  <span className="text-foreground">{selectedStartup.sector}</span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase block font-bold">Current Stage</span>
                  <span className="text-foreground">{selectedStartup.currentStage}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-bold text-muted-foreground uppercase flex items-center gap-1">
                  <User size={14} /> Founder(s) / Directors
                </span>
                <p className="text-foreground font-bold">{selectedStartup.directors.join(", ")}</p>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-bold text-muted-foreground uppercase flex items-center gap-1">
                  <BookOpen size={14} /> Description
                </span>
                <p className="text-muted-foreground leading-relaxed font-normal">{selectedStartup.shortDescription}</p>
              </div>

              {selectedStartup.problem && (
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-muted-foreground uppercase flex items-center gap-1">
                    <HelpCircle size={14} /> Problem Solved
                  </span>
                  <p className="text-muted-foreground leading-relaxed font-normal">{selectedStartup.problem}</p>
                </div>
              )}

              {selectedStartup.solution && (
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-muted-foreground uppercase flex items-center gap-1">
                    <Lightbulb size={14} /> Solution Provided
                  </span>
                  <p className="text-muted-foreground leading-relaxed font-normal">{selectedStartup.solution}</p>
                </div>
              )}

              {selectedStartup.incubationInfo && (
                <div className="space-y-1.5 bg-green-50/50 border border-green-200/50 p-4 rounded-xl">
                  <span className="text-xs font-bold text-green-700 uppercase block">CMRIT Incubation details</span>
                  <p className="text-green-800 text-xs leading-relaxed font-medium mt-1">
                    {selectedStartup.incubationInfo}
                  </p>
                </div>
              )}

              {selectedStartup.website && (
                <div className="border-t pt-4 flex justify-end">
                  <Button
                    onClick={() => window.open(selectedStartup.website, "_blank")}
                    className="gap-1.5 font-semibold rounded-xl"
                  >
                    Visit Startup Website <ExternalLink size={14} />
                  </Button>
                </div>
              )}
            </div>
          </DialogContent>
        )}
      </Dialog>

      <Footer />
    </div>
  );
};

export default FacultyStartups;
