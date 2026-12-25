import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, ChevronRight, Loader2 } from "lucide-react";
import { startupsAPI } from "@/features/startups/api";
import { uploadsAPI } from "@/features/uploads/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

type Track = "startup" | "idea";

interface IdeaJumpInSectionProps {
  initialTrack?: Track;
}

const inputClass =
  "mt-2 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-foreground outline-none transition focus:border-primary";
const labelClass = "block text-sm font-semibold text-foreground";

const IdeaJumpInSection = ({ initialTrack = "startup" }: IdeaJumpInSectionProps) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [track, setTrack] = useState<Track>(initialTrack);
  const [applicantType, setApplicantType] = useState<"student" | "faculty" | "external">("student");

  // Submit state
  const [submitting, setSubmitting] = useState(false);
  const [successInfo, setSuccessInfo] = useState<{ applicationId: string; status: string } | null>(null);

  // File uploading states
  const [uploadingSurvey, setUploadingSurvey] = useState(false);
  const [uploadingScreenshots, setUploadingScreenshots] = useState(false);

  // Form Data States for Track === "startup"
  const [startupForm, setStartupForm] = useState<any>({
    founderInformation: {
      name: "",
      email: "",
      phone: "",
      collegeDeptYear: "",
      linkedin: "",
      github: "",
      prevExperience: "",
      prevExperienceDetails: "",
      workExperience: "",
    },
    teamDetails: { size: 1, duration: "", cofounders: "", equitySplit: "", conflicts: "" },
    startupBasics: { name: "", tagline: "", elevatorPitch: "", problemStatement: "", targetAudience: "" },
    problemValidation: {
      validationDiscovery: "",
      validationExperience: "",
      validationInterviewsCount: 0,
      validationSurveyLink: "",
      validationInsights: "",
      validationSurveyFile: "",
    },
    solutionDetails: { solutionExplanation: "", solutionBetter: "", solutionFeatures: "", solutionReplicate: "" },
    productStage: { currentStage: "", demoLink: "", screenshots: [] },
    tractionMetrics: { usersCount: 0, activeUsers: "", growthRate: 0, revenue: "", retentionRate: "" },
    targetMarket: { targetAudienceText: "", marketSize: "", geographyFocus: "" },
    competition: { competitors: "", competitorsPros: "", whyChooseUs: "", uniqueAdvantage: "" },
    businessModel: { revenueModel: "", pricingStrategy: "", revenueStreams: "", unitEconomics: "" },
    techOperations: { techStack: "", productBuilder: "", dependencies: "", scalabilityConcerns: "" },
    growthStrategy: { userAcquisition: "", marketingChannels: "", experimentsTried: "" },
    supportRequired: { supportOptions: [], supportHelpExplain: "" },
    roadmapVision: { goals3Months: "", goals6Months: "", longTermVision: "" },
    fundingStatus: { fundingStatus: "", fundingDetails: "", raisingPlans: "" },
    founderMindset: { whyBuild: "", biggestChallenge: "", actionOnFailure: "" },
    finalFilter: { whySelect: "" },
  });

  // Form Data States for Track === "idea"
  const [ideaForm, setIdeaForm] = useState<any>({
    personalInfo: { name: "", email: "", phone: "", collegeDeptYear: "", linkedin: "", github: "" },
    ideaBasics: { title: "", targetAudience: "", elevatorPitch: "", problemStatement: "" },
    problemUnderstanding: { whyExists: "", currentSolutions: "", currentSolutionsCons: "" },
    solutionDetails: { ideaDetails: "", keyFeatures: "", whyWillWork: "" },
    validationLight: { talkedToUsers: "", talkedToUsersInsights: "", researchDone: "" },
    teamCollaboration: { teamType: "", lookingForCofounders: "", preferredRoles: "" },
    interestCommitment: { whyBuild: "", hoursPerWeek: 0, readyLongTerm: "" },
    flexibility: { openToChange: "", openToJoinOther: "" },
    supportNeeded: { supportOptions: [] },
    goals: { primaryGoal: "" },
    thinkingAbility: { actionOnFailure: "", careProblem: "" },
    finalFilter: { whySelect: "" },
  });

  const startupSupportOptions = useMemo(
    () => ["Tech/Product Development", "UI/UX", "Marketing & Growth", "Fundraising", "Legal/Compliance", "Hiring"],
    [],
  );

  const ideaSupportOptions = useMemo(
    () => ["Idea validation", "Finding team", "Tech help", "Business strategy", "Mentorship"],
    [],
  );

  // Checkbox handlers
  const handleStartupSupportCheckbox = (option: string, checked: boolean) => {
    setStartupForm((prev: any) => {
      const current = prev.supportRequired.supportOptions || [];
      const updated = checked ? [...current, option] : current.filter((o: string) => o !== option);
      return {
        ...prev,
        supportRequired: { ...prev.supportRequired, supportOptions: updated },
      };
    });
  };

  const handleIdeaSupportCheckbox = (option: string, checked: boolean) => {
    setIdeaForm((prev: any) => {
      const current = prev.supportNeeded.supportOptions || [];
      const updated = checked ? [...current, option] : current.filter((o: string) => o !== option);
      return {
        ...prev,
        supportNeeded: { ...prev.supportNeeded, supportOptions: updated },
      };
    });
  };

  const handleStartupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !startupForm.founderInformation.name ||
      !startupForm.founderInformation.email ||
      !startupForm.founderInformation.phone
    ) {
      toast({
        title: "Incomplete Form",
        description: "Please complete Founder Name, Email, and Phone number.",
        variant: "destructive",
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await startupsAPI.submitApplication({
        applicantType,
        ventureStage: "startup",
        formData: startupForm,
      });
      if (res && res.applicationId) {
        setSuccessInfo({ applicationId: res.applicationId, status: res.status });
        toast({ title: "Application Submitted!" });
      }
    } catch (err: any) {
      toast({
        title: "Submission Failed",
        description: err.message || "Failed to submit application.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleIdeaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ideaForm.personalInfo.name || !ideaForm.personalInfo.email || !ideaForm.personalInfo.phone) {
      toast({
        title: "Incomplete Form",
        description: "Please complete Name, Email, and Phone number.",
        variant: "destructive",
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await startupsAPI.submitApplication({
        applicantType,
        ventureStage: "idea",
        formData: ideaForm,
      });
      if (res && res.applicationId) {
        setSuccessInfo({ applicationId: res.applicationId, status: res.status });
        toast({ title: "Ideation Form Submitted!" });
      }
    } catch (err: any) {
      toast({
        title: "Submission Failed",
        description: err.message || "Failed to submit ideation form.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (successInfo) {
    return (
      <section className="py-16 md:py-24">
        <div className="mx-auto w-full max-w-[800px] px-4">
          <div className="rounded-3xl border border-border/50 bg-card p-8 md:p-12 text-center shadow-2xl backdrop-blur-md space-y-6">
            <div className="w-16 h-16 rounded-full bg-green-100 text-green-600 flex items-center justify-center mx-auto border border-green-200">
              <CheckCircle2 size={36} />
            </div>
            <h2 className="text-3xl font-extrabold text-foreground">Application Submitted Successfully 🎉</h2>
            <p className="text-muted-foreground text-sm max-w-md mx-auto leading-relaxed">
              Thank you for applying to the CMRIT Incubation Center. Our incubation team will review your application
              and update you.
            </p>

            <div className="bg-[#edf6fa] border border-[#d4e9f3] rounded-2xl p-6 text-left space-y-3.5 max-w-md mx-auto">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-[#1b4353]/70 uppercase">Application ID</span>
                <span className="text-sm font-mono font-bold text-[#1b4353]">{successInfo.applicationId}</span>
              </div>
              <div className="flex justify-between items-center border-t border-[#d4e9f3] pt-3">
                <span className="text-xs font-bold text-[#1b4353]/70 uppercase">Initial Status</span>
                <span className="text-xs font-bold bg-[#b7d07a] text-slate-800 border px-2 py-0.5 rounded-lg">
                  {successInfo.status}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4">
              <Button
                onClick={() => navigate("/dashboard?tab=incubation")}
                className="px-8 py-5 rounded-xl font-bold gap-1.5 shadow-md"
              >
                Track Application Dashboard <ChevronRight size={16} />
              </Button>
              <Button variant="outline" onClick={() => navigate("/")} className="px-8 py-5 rounded-xl font-bold">
                Back to Home
              </Button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="jump-in" className="relative py-16 md:py-24">
      <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-border/50 bg-card/85 p-6 shadow-2xl backdrop-blur-md md:p-10">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-3xl font-extrabold text-foreground md:text-4xl">Apply for Incubation 🚀</h2>
            <p className="text-sm text-muted-foreground font-medium leading-relaxed">
              Tell us where you are in your journey so we can understand how CMRIT Makerspace can support you.
            </p>
          </div>

          {/* Venture Stage Toggle (Startup / Idea) */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setTrack("startup")}
              className={`rounded-full px-6 py-2.5 text-sm font-bold transition shadow-sm ${
                track === "startup"
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-white text-foreground hover:border-primary/40"
              }`}
            >
              I Have a Startup
            </button>
            <button
              type="button"
              onClick={() => setTrack("idea")}
              className={`rounded-full px-6 py-2.5 text-sm font-bold transition shadow-sm ${
                track === "idea"
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-white text-foreground hover:border-primary/40"
              }`}
            >
              I Have an Idea
            </button>
          </div>

          {/* Applicant Type Selection Section */}
          <div className="mt-10 max-w-xl mx-auto rounded-2xl border border-border bg-white/70 p-5 md:p-6 text-center space-y-4">
            <span className="text-sm font-bold text-foreground uppercase tracking-wide block">Who are you? *</span>
            <div className="grid grid-cols-3 gap-3">
              {(["student", "faculty", "external"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setApplicantType(type)}
                  className={`py-3 text-xs font-bold rounded-xl border transition capitalize ${
                    applicantType === type
                      ? "bg-primary/10 text-primary border-primary/30"
                      : "bg-white border-border text-foreground hover:bg-slate-50"
                  }`}
                >
                  {type === "external" ? "External Entrepreneur" : type}
                </button>
              ))}
            </div>
          </div>

          {track === "startup" ? (
            <form onSubmit={handleStartupSubmit} className="mt-10 space-y-6 max-w-4xl mx-auto">
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 text-center">
                <h3 className="text-xl font-extrabold text-foreground">FORM 1 - I HAVE A STARTUP</h3>
                <p className="text-xs text-muted-foreground font-semibold mt-1">
                  Please provide detailed answers to help evaluate your application.
                </p>
              </div>

              {/* 1. Founder Information */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">1. Founder Information</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Full Name *
                    <input
                      className={inputClass}
                      type="text"
                      required
                      value={startupForm.founderInformation.name}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          founderInformation: { ...prev.founderInformation, name: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Email *
                    <input
                      className={inputClass}
                      type="email"
                      required
                      value={startupForm.founderInformation.email}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          founderInformation: { ...prev.founderInformation, email: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Phone Number *
                    <input
                      className={inputClass}
                      type="tel"
                      required
                      value={startupForm.founderInformation.phone}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          founderInformation: { ...prev.founderInformation, phone: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    College / Department / Year
                    <input
                      className={inputClass}
                      type="text"
                      placeholder="e.g. CMRIT / CSE / 3rd Year"
                      value={startupForm.founderInformation.collegeDeptYear}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          founderInformation: { ...prev.founderInformation, collegeDeptYear: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    LinkedIn Profile
                    <input
                      className={inputClass}
                      type="url"
                      placeholder="https://linkedin.com/in/..."
                      value={startupForm.founderInformation.linkedin}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          founderInformation: { ...prev.founderInformation, linkedin: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    GitHub / Portfolio URL
                    <input
                      className={inputClass}
                      type="url"
                      value={startupForm.founderInformation.github}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          founderInformation: { ...prev.founderInformation, github: e.target.value },
                        }))
                      }
                    />
                  </label>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Previous startup experience?
                    <select
                      className={inputClass}
                      value={startupForm.founderInformation.prevExperience}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          founderInformation: { ...prev.founderInformation, prevExperience: e.target.value },
                        }))
                      }
                    >
                      <option value="">Select</option>
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                  </label>
                  <label className={labelClass}>
                    If yes, details
                    <textarea
                      className={inputClass}
                      rows={2}
                      value={startupForm.founderInformation.prevExperienceDetails}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          founderInformation: { ...prev.founderInformation, prevExperienceDetails: e.target.value },
                        }))
                      }
                    />
                  </label>
                </div>
                <label className={labelClass}>
                  Any internships / work experience?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.founderInformation.workExperience}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        founderInformation: { ...prev.founderInformation, workExperience: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 2. Team Details */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">2. Team Details</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Team Size
                    <input
                      className={inputClass}
                      type="number"
                      min={1}
                      value={startupForm.teamDetails.size}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          teamDetails: { ...prev.teamDetails, size: parseInt(e.target.value) || 1 },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    How long have you worked together?
                    <input
                      className={inputClass}
                      type="text"
                      placeholder="e.g. 6 months, 1 year"
                      value={startupForm.teamDetails.duration}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          teamDetails: { ...prev.teamDetails, duration: e.target.value },
                        }))
                      }
                    />
                  </label>
                </div>
                <label className={labelClass}>
                  Co-founder names + roles
                  <textarea
                    className={inputClass}
                    rows={2}
                    placeholder="Name (Role), Name (Role)..."
                    value={startupForm.teamDetails.cofounders}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        teamDetails: { ...prev.teamDetails, cofounders: e.target.value },
                      }))
                    }
                  />
                </label>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Equity split (optional)
                    <input
                      className={inputClass}
                      type="text"
                      placeholder="e.g. 60/40, 50/50"
                      value={startupForm.teamDetails.equitySplit}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          teamDetails: { ...prev.teamDetails, equitySplit: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Any conflicts in team?
                    <select
                      className={inputClass}
                      value={startupForm.teamDetails.conflicts}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          teamDetails: { ...prev.teamDetails, conflicts: e.target.value },
                        }))
                      }
                    >
                      <option value="">Select</option>
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* 3. Startup Basics */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">3. Startup Basics</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Startup Name *
                    <input
                      className={inputClass}
                      type="text"
                      required
                      value={startupForm.startupBasics.name}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          startupBasics: { ...prev.startupBasics, name: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Tagline (max 15 words)
                    <input
                      className={inputClass}
                      type="text"
                      maxLength={120}
                      value={startupForm.startupBasics.tagline}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          startupBasics: { ...prev.startupBasics, tagline: e.target.value },
                        }))
                      }
                    />
                  </label>
                </div>
                <label className={labelClass}>
                  Elevator Pitch (max 100 words)
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={startupForm.startupBasics.elevatorPitch}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        startupBasics: { ...prev.startupBasics, elevatorPitch: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Problem Statement (detailed)
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={startupForm.startupBasics.problemStatement}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        startupBasics: { ...prev.startupBasics, problemStatement: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Who faces this problem?
                  <textarea
                    className={inputClass}
                    rows={2}
                    placeholder="Specify target demographics..."
                    value={startupForm.startupBasics.targetAudience}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        startupBasics: { ...prev.startupBasics, targetAudience: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 4. Problem Validation */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">4. Problem Validation</h4>
                <label className={labelClass}>
                  How did you discover this problem?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.problemValidation.validationDiscovery}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        problemValidation: { ...prev.problemValidation, validationDiscovery: e.target.value },
                      }))
                    }
                  />
                </label>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Have you personally experienced it?
                    <select
                      className={inputClass}
                      value={startupForm.problemValidation.validationExperience}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          problemValidation: { ...prev.problemValidation, validationExperience: e.target.value },
                        }))
                      }
                    >
                      <option value="">Select</option>
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                  </label>
                  <label className={labelClass}>
                    Number of people interviewed
                    <input
                      className={inputClass}
                      type="number"
                      min={0}
                      value={startupForm.problemValidation.validationInterviewsCount}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          problemValidation: {
                            ...prev.problemValidation,
                            validationInterviewsCount: parseInt(e.target.value) || 0,
                          },
                        }))
                      }
                    />
                  </label>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Any survey data link
                    <input
                      className={inputClass}
                      type="url"
                      placeholder="https://docs.google.com/forms/..."
                      value={startupForm.problemValidation.validationSurveyLink}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          problemValidation: { ...prev.problemValidation, validationSurveyLink: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <div className={labelClass}>
                    Upload survey data / report
                    <Input
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,image/*"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingSurvey(true);
                        try {
                          const res = await uploadsAPI.uploadResourceFile(file);
                          if (res && res.url) {
                            setStartupForm((prev: any) => ({
                              ...prev,
                              problemValidation: { ...prev.problemValidation, validationSurveyFile: res.url },
                            }));
                            toast({ title: "Survey file uploaded!" });
                          }
                        } catch (err: any) {
                          toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
                        } finally {
                          setUploadingSurvey(false);
                        }
                      }}
                      className="mt-2 bg-white"
                    />
                    {uploadingSurvey && (
                      <span className="text-xs text-muted-foreground animate-pulse mt-1 block">
                        Uploading to Cloudinary...
                      </span>
                    )}
                    {startupForm.problemValidation.validationSurveyFile && (
                      <span className="text-xs text-green-600 block mt-1 truncate">
                        Uploaded: {startupForm.problemValidation.validationSurveyFile}
                      </span>
                    )}
                  </div>
                </div>
                <label className={labelClass}>
                  Key insights from users
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.problemValidation.validationInsights}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        problemValidation: { ...prev.problemValidation, validationInsights: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 5. Solution Details */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">5. Solution Details</h4>
                <label className={labelClass}>
                  Your solution explained clearly
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={startupForm.solutionDetails.solutionExplanation}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        solutionDetails: { ...prev.solutionDetails, solutionExplanation: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Why is your solution better?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.solutionDetails.solutionBetter}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        solutionDetails: { ...prev.solutionDetails, solutionBetter: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Key features (bullet points)
                  <textarea
                    className={inputClass}
                    rows={2}
                    placeholder="Feature 1, Feature 2..."
                    value={startupForm.solutionDetails.solutionFeatures}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        solutionDetails: { ...prev.solutionDetails, solutionFeatures: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  What makes it hard to replicate?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.solutionDetails.solutionReplicate}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        solutionDetails: { ...prev.solutionDetails, solutionReplicate: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 6. Product Stage */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">6. Product Stage</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Current stage
                    <select
                      className={inputClass}
                      value={startupForm.productStage.currentStage}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          productStage: { ...prev.productStage, currentStage: e.target.value },
                        }))
                      }
                    >
                      <option value="">Select stage</option>
                      <option value="Idea">Idea</option>
                      <option value="Prototype">Prototype</option>
                      <option value="MVP">MVP</option>
                      <option value="Live">Live / Market Entry</option>
                    </select>
                  </label>
                  <label className={labelClass}>
                    Demo link / Website / GitHub URL
                    <input
                      className={inputClass}
                      type="url"
                      value={startupForm.productStage.demoLink}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          productStage: { ...prev.productStage, demoLink: e.target.value },
                        }))
                      }
                    />
                  </label>
                </div>
                <div className={labelClass}>
                  Upload product screenshots / Pitch deck
                  <Input
                    type="file"
                    multiple
                    accept="image/*,.pdf"
                    onChange={async (e) => {
                      const files = e.target.files;
                      if (!files || files.length === 0) return;
                      setUploadingScreenshots(true);
                      try {
                        const urls: string[] = [];
                        for (let i = 0; i < files.length; i++) {
                          const res = await uploadsAPI.uploadResourceFile(files[i]);
                          if (res && res.url) urls.push(res.url);
                        }
                        setStartupForm((prev: any) => ({
                          ...prev,
                          productStage: {
                            ...prev.productStage,
                            screenshots: [...prev.productStage.screenshots, ...urls],
                          },
                        }));
                        toast({ title: "Screenshots uploaded successfully!" });
                      } catch (err: any) {
                        toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
                      } finally {
                        setUploadingScreenshots(false);
                      }
                    }}
                    className="mt-2 bg-white"
                  />
                  {uploadingScreenshots && (
                    <span className="text-xs text-muted-foreground animate-pulse mt-1 block">
                      Uploading to Cloudinary...
                    </span>
                  )}
                  {startupForm.productStage.screenshots.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {startupForm.productStage.screenshots.map((url: string, idx: number) => (
                        <span
                          key={idx}
                          className="text-[10px] bg-slate-100 border px-2 py-0.5 rounded truncate max-w-[150px] font-mono block"
                        >
                          File {idx + 1}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 7. Traction & Metrics */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">7. Traction & Metrics</h4>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <label className={labelClass}>
                    Number of users
                    <input
                      className={inputClass}
                      type="number"
                      min={0}
                      value={startupForm.tractionMetrics.usersCount}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          tractionMetrics: { ...prev.tractionMetrics, usersCount: parseInt(e.target.value) || 0 },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Active users (DAU/MAU)
                    <input
                      className={inputClass}
                      type="text"
                      value={startupForm.tractionMetrics.activeUsers}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          tractionMetrics: { ...prev.tractionMetrics, activeUsers: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Growth rate (%)
                    <input
                      className={inputClass}
                      type="number"
                      min={0}
                      value={startupForm.tractionMetrics.growthRate}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          tractionMetrics: { ...prev.tractionMetrics, growthRate: parseInt(e.target.value) || 0 },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Revenue (if any)
                    <input
                      className={inputClass}
                      type="text"
                      value={startupForm.tractionMetrics.revenue}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          tractionMetrics: { ...prev.tractionMetrics, revenue: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Retention rate (if known)
                    <input
                      className={inputClass}
                      type="text"
                      value={startupForm.tractionMetrics.retentionRate}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          tractionMetrics: { ...prev.tractionMetrics, retentionRate: e.target.value },
                        }))
                      }
                    />
                  </label>
                </div>
              </div>

              {/* 8. Target Market */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">8. Target Market</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Target audience (very specific)
                    <textarea
                      className={inputClass}
                      rows={2}
                      value={startupForm.targetMarket.targetAudienceText}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          targetMarket: { ...prev.targetMarket, targetAudienceText: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Market size (TAM/SAM/SOM)
                    <input
                      className={inputClass}
                      type="text"
                      value={startupForm.targetMarket.marketSize}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          targetMarket: { ...prev.targetMarket, marketSize: e.target.value },
                        }))
                      }
                    />
                  </label>
                </div>
                <label className={labelClass}>
                  Geography focus
                  <input
                    className={inputClass}
                    type="text"
                    placeholder="e.g. Bangalore, India, global"
                    value={startupForm.targetMarket.geographyFocus}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        targetMarket: { ...prev.targetMarket, geographyFocus: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 9. Competition */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">9. Competition</h4>
                <label className={labelClass}>
                  List competitors
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.competition.competitors}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        competition: { ...prev.competition, competitors: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  What are they doing well?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.competition.competitorsPros}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        competition: { ...prev.competition, competitorsPros: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Why will users choose you?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.competition.whyChooseUs}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        competition: { ...prev.competition, whyChooseUs: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Your unique advantage (USP)
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.competition.uniqueAdvantage}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        competition: { ...prev.competition, uniqueAdvantage: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 10. Business Model */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">10. Business Model</h4>
                <label className={labelClass}>
                  How will you make money?
                  <textarea
                    className={inputClass}
                    rows={2}
                    placeholder="SaaS subscription, transactional fee, ads..."
                    value={startupForm.businessModel.revenueModel}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        businessModel: { ...prev.businessModel, revenueModel: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Pricing strategy
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.businessModel.pricingStrategy}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        businessModel: { ...prev.businessModel, pricingStrategy: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Expected revenue streams
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.businessModel.revenueStreams}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        businessModel: { ...prev.businessModel, revenueStreams: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Unit economics (CAC / LTV / Margin)
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.businessModel.unitEconomics}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        businessModel: { ...prev.businessModel, unitEconomics: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 11. Tech & Operations */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">11. Tech & Operations</h4>
                <label className={labelClass}>
                  Tech stack
                  <input
                    className={inputClass}
                    type="text"
                    placeholder="e.g. React, Node, MongoDB, Python"
                    value={startupForm.techOperations.techStack}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        techOperations: { ...prev.techOperations, techStack: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Who built the product?
                  <input
                    className={inputClass}
                    type="text"
                    value={startupForm.techOperations.productBuilder}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        techOperations: { ...prev.techOperations, productBuilder: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Any dependencies (APIs/tools)?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.techOperations.dependencies}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        techOperations: { ...prev.techOperations, dependencies: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Scalability concerns?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.techOperations.scalabilityConcerns}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        techOperations: { ...prev.techOperations, scalabilityConcerns: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 12. Growth Strategy */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">12. Growth Strategy</h4>
                <label className={labelClass}>
                  How will you acquire users?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.growthStrategy.userAcquisition}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        growthStrategy: { ...prev.growthStrategy, userAcquisition: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Marketing channels planned
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.growthStrategy.marketingChannels}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        growthStrategy: { ...prev.growthStrategy, marketingChannels: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Any experiments tried?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.growthStrategy.experimentsTried}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        growthStrategy: { ...prev.growthStrategy, experimentsTried: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 13. Support Required */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">13. Support Required (Mentor Matching Core)</h4>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 mt-2">
                  {startupSupportOptions.map((option) => (
                    <label
                      key={option}
                      className="flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm text-foreground cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        value={option}
                        checked={(startupForm.supportRequired.supportOptions || []).includes(option)}
                        onChange={(e) => handleStartupSupportCheckbox(option, e.target.checked)}
                      />
                      {option}
                    </label>
                  ))}
                </div>
                <label className="block text-sm font-semibold text-foreground mt-4">
                  Explain specifically what help you need
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={startupForm.supportRequired.supportHelpExplain}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        supportRequired: { ...prev.supportRequired, supportHelpExplain: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 14. Roadmap & Vision */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">14. Roadmap & Vision</h4>
                <label className={labelClass}>
                  Goals for next 3 months
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.roadmapVision.goals3Months}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        roadmapVision: { ...prev.roadmapVision, goals3Months: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Goals for next 6 months
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.roadmapVision.goals6Months}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        roadmapVision: { ...prev.roadmapVision, goals6Months: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Long-term vision (1-3 years)
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.roadmapVision.longTermVision}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        roadmapVision: { ...prev.roadmapVision, longTermVision: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 15. Funding Status */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">15. Funding Status</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Current funding status
                    <select
                      className={inputClass}
                      value={startupForm.fundingStatus.fundingStatus}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          fundingStatus: { ...prev.fundingStatus, fundingStatus: e.target.value },
                        }))
                      }
                    >
                      <option value="">Select</option>
                      <option value="Bootstrapped">Bootstrapped</option>
                      <option value="Self-funded">Self-funded</option>
                      <option value="Pre-seed / Angel">Pre-seed / Angel Funded</option>
                      <option value="Seed Funded">Seed Funded</option>
                    </select>
                  </label>
                  <label className={labelClass}>
                    If funded: amount + source
                    <input
                      className={inputClass}
                      type="text"
                      value={startupForm.fundingStatus.fundingDetails}
                      onChange={(e) =>
                        setStartupForm((prev: any) => ({
                          ...prev,
                          fundingStatus: { ...prev.fundingStatus, fundingDetails: e.target.value },
                        }))
                      }
                    />
                  </label>
                </div>
                <label className={labelClass}>
                  Planning to raise?
                  <select
                    className={inputClass}
                    value={startupForm.fundingStatus.raisingPlans}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        fundingStatus: { ...prev.fundingStatus, raisingPlans: e.target.value },
                      }))
                    }
                  >
                    <option value="">Select</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                </label>
              </div>

              {/* 16. Founder Mindset */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">16. Founder Mindset</h4>
                <label className={labelClass}>
                  Why are you building this startup?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.founderMindset.whyBuild}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        founderMindset: { ...prev.founderMindset, whyBuild: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Biggest challenge faced so far
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.founderMindset.biggestChallenge}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        founderMindset: { ...prev.founderMindset, biggestChallenge: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  What will you do if this fails?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={startupForm.founderMindset.actionOnFailure}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        founderMindset: { ...prev.founderMindset, actionOnFailure: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 17. Final Filter Question */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">17. Final Filter Question</h4>
                <label className={labelClass}>
                  Why should our incubation center select you? *
                  <textarea
                    className={inputClass}
                    rows={3}
                    required
                    value={startupForm.finalFilter.whySelect}
                    onChange={(e) =>
                      setStartupForm((prev: any) => ({
                        ...prev,
                        finalFilter: { ...prev.finalFilter, whySelect: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              <div className="flex justify-end pt-4">
                <Button
                  type="submit"
                  disabled={submitting}
                  className="rounded-full bg-primary px-8 py-6 text-sm font-bold text-primary-foreground shadow-lg hover:opacity-95"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting Application...
                    </>
                  ) : (
                    "Submit Incubation Application"
                  )}
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleIdeaSubmit} className="mt-10 space-y-6 max-w-4xl mx-auto">
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 text-center">
                <h3 className="text-xl font-extrabold text-foreground">FORM 2 - IDEATION STAGE</h3>
                <p className="text-xs text-muted-foreground font-semibold mt-1">
                  Focus on problem validation and your developmental hypothesis.
                </p>
              </div>

              {/* 1. Personal Info */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">1. Personal Info</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Full Name *
                    <input
                      className={inputClass}
                      type="text"
                      required
                      value={ideaForm.personalInfo.name}
                      onChange={(e) =>
                        setIdeaForm((prev: any) => ({
                          ...prev,
                          personalInfo: { ...prev.personalInfo, name: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Email *
                    <input
                      className={inputClass}
                      type="email"
                      required
                      value={ideaForm.personalInfo.email}
                      onChange={(e) =>
                        setIdeaForm((prev: any) => ({
                          ...prev,
                          personalInfo: { ...prev.personalInfo, email: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Phone Number *
                    <input
                      className={inputClass}
                      type="tel"
                      required
                      value={ideaForm.personalInfo.phone}
                      onChange={(e) =>
                        setIdeaForm((prev: any) => ({
                          ...prev,
                          personalInfo: { ...prev.personalInfo, phone: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    College / Department / Year
                    <input
                      className={inputClass}
                      type="text"
                      placeholder="e.g. CMRIT / EEE / 4th Year"
                      value={ideaForm.personalInfo.collegeDeptYear}
                      onChange={(e) =>
                        setIdeaForm((prev: any) => ({
                          ...prev,
                          personalInfo: { ...prev.personalInfo, collegeDeptYear: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    LinkedIn Profile
                    <input
                      className={inputClass}
                      type="url"
                      value={ideaForm.personalInfo.linkedin}
                      onChange={(e) =>
                        setIdeaForm((prev: any) => ({
                          ...prev,
                          personalInfo: { ...prev.personalInfo, linkedin: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    GitHub / Portfolio URL
                    <input
                      className={inputClass}
                      type="url"
                      value={ideaForm.personalInfo.github}
                      onChange={(e) =>
                        setIdeaForm((prev: any) => ({
                          ...prev,
                          personalInfo: { ...prev.personalInfo, github: e.target.value },
                        }))
                      }
                    />
                  </label>
                </div>
              </div>

              {/* 2. Idea Basics */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">2. Idea Basics</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Idea Title *
                    <input
                      className={inputClass}
                      type="text"
                      required
                      value={ideaForm.ideaBasics.title}
                      onChange={(e) =>
                        setIdeaForm((prev: any) => ({
                          ...prev,
                          ideaBasics: { ...prev.ideaBasics, title: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Who faces this problem?
                    <input
                      className={inputClass}
                      type="text"
                      value={ideaForm.ideaBasics.targetAudience}
                      onChange={(e) =>
                        setIdeaForm((prev: any) => ({
                          ...prev,
                          ideaBasics: { ...prev.ideaBasics, targetAudience: e.target.value },
                        }))
                      }
                    />
                  </label>
                </div>
                <label className={labelClass}>
                  Elevator pitch (1-2 lines)
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={ideaForm.ideaBasics.elevatorPitch}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        ideaBasics: { ...prev.ideaBasics, elevatorPitch: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Problem statement
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={ideaForm.ideaBasics.problemStatement}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        ideaBasics: { ...prev.ideaBasics, problemStatement: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 3. Problem Understanding */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">3. Problem Understanding</h4>
                <label className={labelClass}>
                  Why does this problem exist?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={ideaForm.problemUnderstanding.whyExists}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        problemUnderstanding: { ...prev.problemUnderstanding, whyExists: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  How are people solving it today?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={ideaForm.problemUnderstanding.currentSolutions}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        problemUnderstanding: { ...prev.problemUnderstanding, currentSolutions: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  What's wrong with current solutions?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={ideaForm.problemUnderstanding.currentSolutionsCons}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        problemUnderstanding: { ...prev.problemUnderstanding, currentSolutionsCons: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 4. Proposed Solution */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">4. Proposed Solution</h4>
                <label className={labelClass}>
                  Your idea in detail
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={ideaForm.solutionDetails.ideaDetails}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        solutionDetails: { ...prev.solutionDetails, ideaDetails: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Key features
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={ideaForm.solutionDetails.keyFeatures}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        solutionDetails: { ...prev.solutionDetails, keyFeatures: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Why do you think it will work?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={ideaForm.solutionDetails.whyWillWork}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        solutionDetails: { ...prev.solutionDetails, whyWillWork: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 5. Validation (Light) */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">5. Validation (Light)</h4>
                <label className={labelClass}>
                  Have you talked to users?
                  <select
                    className={inputClass}
                    value={ideaForm.validationLight.talkedToUsers}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        validationLight: { ...prev.validationLight, talkedToUsers: e.target.value },
                      }))
                    }
                  >
                    <option value="">Select</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                </label>
                <label className={labelClass}>
                  If yes, what did you learn?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={ideaForm.validationLight.talkedToUsersInsights}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        validationLight: { ...prev.validationLight, talkedToUsersInsights: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Any research done?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={ideaForm.validationLight.researchDone}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        validationLight: { ...prev.validationLight, researchDone: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 6. Team & Collaboration */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">6. Team & Collaboration</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Solo / Team
                    <select
                      className={inputClass}
                      value={ideaForm.teamCollaboration.teamType}
                      onChange={(e) =>
                        setIdeaForm((prev: any) => ({
                          ...prev,
                          teamCollaboration: { ...prev.teamCollaboration, teamType: e.target.value },
                        }))
                      }
                    >
                      <option value="">Select</option>
                      <option value="Solo">Solo</option>
                      <option value="Team">Team</option>
                    </select>
                  </label>
                  <label className={labelClass}>
                    Looking for co-founders?
                    <select
                      className={inputClass}
                      value={ideaForm.teamCollaboration.lookingForCofounders}
                      onChange={(e) =>
                        setIdeaForm((prev: any) => ({
                          ...prev,
                          teamCollaboration: { ...prev.teamCollaboration, lookingForCofounders: e.target.value },
                        }))
                      }
                    >
                      <option value="">Select</option>
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                  </label>
                </div>
                <label className={labelClass}>
                  Preferred roles in teammates
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={ideaForm.teamCollaboration.preferredRoles}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        teamCollaboration: { ...prev.teamCollaboration, preferredRoles: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 7. Interest & Commitment */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">7. Interest & Commitment</h4>
                <label className={labelClass}>
                  Why do you want to build this?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={ideaForm.interestCommitment.whyBuild}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        interestCommitment: { ...prev.interestCommitment, whyBuild: e.target.value },
                      }))
                    }
                  />
                </label>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Hours per week you can commit
                    <input
                      className={inputClass}
                      type="number"
                      min={0}
                      value={ideaForm.interestCommitment.hoursPerWeek}
                      onChange={(e) =>
                        setIdeaForm((prev: any) => ({
                          ...prev,
                          interestCommitment: {
                            ...prev.interestCommitment,
                            hoursPerWeek: parseInt(e.target.value) || 0,
                          },
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Ready for long-term startup journey?
                    <select
                      className={inputClass}
                      value={ideaForm.interestCommitment.readyLongTerm}
                      onChange={(e) =>
                        setIdeaForm((prev: any) => ({
                          ...prev,
                          interestCommitment: { ...prev.interestCommitment, readyLongTerm: e.target.value },
                        }))
                      }
                    >
                      <option value="">Select</option>
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* 8. Flexibility */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">8. Flexibility</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={labelClass}>
                    Open to changing idea?
                    <select
                      className={inputClass}
                      value={ideaForm.flexibility.openToChange}
                      onChange={(e) =>
                        setIdeaForm((prev: any) => ({
                          ...prev,
                          flexibility: { ...prev.flexibility, openToChange: e.target.value },
                        }))
                      }
                    >
                      <option value="">Select</option>
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                  </label>
                  <label className={labelClass}>
                    Open to joining someone else's startup?
                    <select
                      className={inputClass}
                      value={ideaForm.flexibility.openToJoinOther}
                      onChange={(e) =>
                        setIdeaForm((prev: any) => ({
                          ...prev,
                          flexibility: { ...prev.flexibility, openToJoinOther: e.target.value },
                        }))
                      }
                    >
                      <option value="">Select</option>
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* 9. Support Needed */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">9. Support Needed</h4>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 mt-2">
                  {ideaSupportOptions.map((option) => (
                    <label
                      key={option}
                      className="flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm text-foreground cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        value={option}
                        checked={(ideaForm.supportNeeded.supportOptions || []).includes(option)}
                        onChange={(e) => handleIdeaSupportCheckbox(option, e.target.checked)}
                      />
                      {option}
                    </label>
                  ))}
                </div>
              </div>

              {/* 10. Goals */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">10. Goals</h4>
                <label className={labelClass}>
                  What do you want to achieve in incubation?
                  <select
                    className={inputClass}
                    value={ideaForm.goals.primaryGoal}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({ ...prev, goals: { ...prev.goals, primaryGoal: e.target.value } }))
                    }
                  >
                    <option value="">Select primary goal</option>
                    <option value="Build MVP">Build MVP</option>
                    <option value="Learn Fundamentals">Learn Business Fundamentals</option>
                    <option value="Network / Mentorship">Network / Mentorship</option>
                    <option value="Join Co-founders">Join a Co-founder Team</option>
                  </select>
                </label>
              </div>

              {/* 11. Thinking Ability */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">11. Thinking Ability</h4>
                <label className={labelClass}>
                  If this idea fails, what will you do next?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={ideaForm.thinkingAbility.actionOnFailure}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        thinkingAbility: { ...prev.thinkingAbility, actionOnFailure: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  What's one problem you care deeply about?
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={ideaForm.thinkingAbility.careProblem}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        thinkingAbility: { ...prev.thinkingAbility, careProblem: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              {/* 12. Final Filter */}
              <div className="rounded-2xl border border-border bg-white/70 p-5 md:p-6 space-y-4">
                <h4 className="text-lg font-bold text-foreground">12. Final Filter</h4>
                <label className={labelClass}>
                  Why should we select you? *
                  <textarea
                    className={inputClass}
                    rows={3}
                    required
                    value={ideaForm.finalFilter.whySelect}
                    onChange={(e) =>
                      setIdeaForm((prev: any) => ({
                        ...prev,
                        finalFilter: { ...prev.finalFilter, whySelect: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>

              <div className="flex justify-end pt-4">
                <Button
                  type="submit"
                  disabled={submitting}
                  className="rounded-full bg-primary px-8 py-6 text-sm font-bold text-primary-foreground shadow-lg hover:opacity-95"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting Ideation Form...
                    </>
                  ) : (
                    "Submit Ideation Form"
                  )}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};

export default IdeaJumpInSection;
