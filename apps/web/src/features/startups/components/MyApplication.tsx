import { useQuery } from "@tanstack/react-query";
import { Lightbulb } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { startupsAPI } from "../api";

// The member's incubation application and its progress. Moved out of the old dashboard as it was;
// reworked with the startup application flow (Phase 3.4).
export function MyApplication() {
  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ["startups", "mine"],
    queryFn: () => startupsAPI.getMyApplication().catch(() => ({ application: null })),
  });
  if (query.isLoading) return <Skeleton className="h-48 rounded-2xl" />;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- typed in Phase 3.4
  const startupApp: any = query.data?.application ?? null;

  return !startupApp ? (
    <div className="bg-card border rounded-2xl p-8 text-center space-y-4 shadow-sm">
      <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto border border-primary/20">
        <Lightbulb size={24} />
      </div>
      <h3 className="font-bold text-lg text-foreground">Apply for CMRIT Incubation</h3>
      <p className="text-sm text-muted-foreground max-w-sm mx-auto leading-relaxed">
        Got a startup or budding idea? Turn it into a reality with mentorship, lab facilities and funding support from
        the CMRIT Incubation Center.
      </p>
      <Button onClick={() => navigate("/apply/startup")} className="px-6 py-4.5 rounded-xl font-bold gap-1.5 shadow">
        Start Incubation Application
      </Button>
    </div>
  ) : (
    <div className="space-y-6">
      {/* Application Details Summary */}
      <div className="bg-[#edf6fa] border border-[#d4e9f3] rounded-2xl p-6 shadow-sm grid md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div>
          <span className="text-[10px] text-[#1b4353]/70 uppercase block font-bold">Application ID</span>
          <span className="text-sm font-mono font-bold text-[#1b4353]">{startupApp.applicationId}</span>
        </div>
        <div>
          <span className="text-[10px] text-[#1b4353]/70 uppercase block font-bold">Venture Stage</span>
          <span className="text-xs font-bold text-[#1b4353] capitalize">{startupApp.ventureStage} Stage</span>
        </div>
        <div>
          <span className="text-[10px] text-[#1b4353]/70 uppercase block font-bold">Applicant Category</span>
          <span className="text-xs font-bold text-[#1b4353] capitalize">{startupApp.applicantType}</span>
        </div>
        <div>
          <span className="text-[10px] text-[#1b4353]/70 uppercase block font-bold">Current Status</span>
          <Badge className="bg-[#b7d07a] text-slate-800 border-none font-bold text-xs uppercase px-2.5 py-0.5 rounded-lg">
            {startupApp.status}
          </Badge>
        </div>
      </div>

      {/* Progress Tracker */}
      <div className="bg-card border rounded-2xl p-6 shadow-sm space-y-4">
        <h4 className="font-bold text-foreground text-sm uppercase tracking-wide">Application Tracking Progress</h4>
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pt-2">
          {["Submitted", "Under Review", "Shortlisted", "Interview / Discussion", "Approved", "Incubated"].map(
            (step, idx) => {
              const statusSequence = [
                "Submitted",
                "Under Review",
                "Shortlisted",
                "Interview / Discussion",
                "Approved",
                "Incubated",
              ];
              const currentIdx = statusSequence.indexOf(startupApp.status);

              let stepColor = "text-muted-foreground border-slate-200 bg-slate-50";
              if (step === startupApp.status) {
                stepColor = "text-green-700 border-green-300 bg-green-50 font-bold scale-105 shadow-sm";
              } else if (statusSequence.indexOf(step) < currentIdx && currentIdx !== -1) {
                stepColor = "text-primary border-primary bg-primary/5 font-semibold";
              } else if (startupApp.status === "Rejected" && idx === 0) {
                stepColor = "text-red-700 border-red-300 bg-red-50";
              }

              return (
                <div key={step} className="flex items-center gap-2.5 w-full md:w-auto">
                  <div
                    className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs shrink-0 ${stepColor}`}
                  >
                    {idx + 1}
                  </div>
                  <div className="text-left">
                    <span
                      className={`text-xs block ${stepColor.includes("font-bold") ? "text-foreground font-bold" : "text-muted-foreground"}`}
                    >
                      {step}
                    </span>
                  </div>
                  {idx < 5 && <div className="hidden md:block h-px bg-slate-200 flex-grow mx-2 min-w-[20px]" />}
                </div>
              );
            },
          )}
        </div>
      </div>

      {/* Timeline Reviews Feed */}
      <div className="bg-card border rounded-2xl p-6 shadow-sm space-y-4">
        <h4 className="font-bold text-foreground text-sm uppercase tracking-wide">Incubation Status Timeline</h4>
        <div className="relative border-l border-slate-200 pl-6 ml-3 space-y-6 pt-2">
          {startupApp.reviewHistory.map((history: any, idx: number) => (
            <div key={idx} className="relative">
              <div className="absolute -left-[31px] top-1.5 w-3.5 h-3.5 rounded-full bg-primary border-4 border-white" />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-foreground bg-slate-100 border px-2 py-0.5 rounded-lg uppercase">
                    {history.status}
                  </span>
                  <span className="text-[10px] text-muted-foreground font-medium">
                    {new Date(history.changedAt).toLocaleDateString()} ·{" "}
                    {new Date(history.changedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed font-normal">{history.note}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Submitted Information Accordion */}
      <div className="bg-card border rounded-2xl p-6 shadow-sm space-y-4">
        <h4 className="font-bold text-foreground text-sm uppercase tracking-wide">Submitted Venture Details</h4>
        <div className="grid md:grid-cols-2 gap-4 text-xs">
          <div className="border border-border/80 rounded-xl p-4 space-y-2.5">
            <h5 className="font-bold text-foreground border-b pb-1">Venture Information</h5>
            <p>
              <span className="text-muted-foreground font-semibold">Title/Name:</span>{" "}
              {startupApp.formData.startupBasics?.name || startupApp.formData.ideaBasics?.title || "Unnamed"}
            </p>
            <p>
              <span className="text-muted-foreground font-semibold">Tagline/Topic:</span>{" "}
              {startupApp.formData.startupBasics?.tagline || startupApp.formData.ideaBasics?.elevatorPitch || "N/A"}
            </p>
            <p>
              <span className="text-muted-foreground font-semibold">Problem:</span>{" "}
              {startupApp.formData.startupBasics?.problemStatement ||
                startupApp.formData.ideaBasics?.problemStatement ||
                "N/A"}
            </p>
          </div>
          <div className="border border-border/80 rounded-xl p-4 space-y-2.5">
            <h5 className="font-bold text-foreground border-b pb-1">Primary Founder Details</h5>
            <p>
              <span className="text-muted-foreground font-semibold">Name:</span>{" "}
              {startupApp.formData.founderInformation?.name || startupApp.formData.personalInfo?.name || "N/A"}
            </p>
            <p>
              <span className="text-muted-foreground font-semibold">Email:</span>{" "}
              {startupApp.formData.founderInformation?.email || startupApp.formData.personalInfo?.email || "N/A"}
            </p>
            <p>
              <span className="text-muted-foreground font-semibold">Phone:</span>{" "}
              {startupApp.formData.founderInformation?.phone || startupApp.formData.personalInfo?.phone || "N/A"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
