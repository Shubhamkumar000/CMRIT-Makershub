import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle2, ShieldCheck, Building2, Cpu, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { msmeAPI } from "@/features/msme/api";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

const businessTypes = ["Proprietorship", "Partnership", "LLP", "Private Limited", "Other"];
const businessStages = ["Idea", "Prototype", "Early Revenue", "Growing", "Established"];

const supportOptions = [
  { id: "Infrastructure / Lab Access", label: "Infrastructure / Lab Access" },
  { id: "Product Prototyping", label: "Product Prototyping" },
  { id: "Technology Support", label: "Technology Support" },
  { id: "Software Development", label: "Software Development" },
  { id: "AI / ML Support", label: "AI / ML Support" },
  { id: "IoT / Hardware Support", label: "IoT / Hardware Support" },
  { id: "Testing & Validation", label: "Testing & Validation" },
  { id: "Funding / Grants", label: "Funding / Grants" },
  { id: "Business & Marketing", label: "Business & Marketing" },
  { id: "Legal / IP Support", label: "Legal / IP Support" },
  { id: "Government Schemes", label: "Government Schemes" },
  { id: "Industry Connections", label: "Industry Connections" },
  { id: "Student Interns / Talent", label: "Student Interns / Talent" },
  { id: "Mentorship", label: "Mentorship" },
  { id: "Other", label: "Other" },
];

const MsmeOnboard = () => {
  const navigate = useNavigate();
  const { user, isLoading, refreshUser } = useAuth();
  const [checkingProfile, setCheckingProfile] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successData, setSuccessData] = useState<any>(null);

  // Form states
  const [form, setForm] = useState({
    businessName: "",
    founderName: "",
    email: "",
    phone: "",
    udyamNumber: "",
    registrationDate: "",
    businessType: "",
    sector: "",
    productService: "",
    description: "",
    businessStage: "",
    supportDescription: "",
  });
  const [supportRequired, setSupportRequired] = useState<string[]>([]);

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      toast({
        title: "Authentication Required",
        description: "Please log in to connect your MSME.",
        variant: "destructive",
      });
      navigate("/login");
      return;
    }

    // Prefill details from user profile
    setForm((prev) => ({
      ...prev,
      founderName: user.name || "",
      email: user.email || "",
      phone: user.phone || "",
    }));

    // Check if MSME profile already exists for this user
    const checkProfile = async () => {
      try {
        const res = await msmeAPI.getMyProfile();
        if (res && res.msme) {
          // Profile exists, go to dashboard
          navigate("/msme/dashboard");
        }
      } catch (err) {
        // No profile exists, let them fill the form
        console.log("No existing MSME profile found, proceeding with onboarding.");
      } finally {
        setCheckingProfile(false);
      }
    };

    checkProfile();
  }, [user, isLoading, navigate]);

  const handleFieldChange = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSupportCheckboxChange = (id: string, checked: boolean) => {
    if (checked) {
      setSupportRequired((prev) => [...prev, id]);
    } else {
      setSupportRequired((prev) => prev.filter((item) => item !== id));
    }
  };

  const getValidationError = () => {
    if (!form.businessName.trim()) return "Business / Startup Name is required.";
    if (!form.founderName.trim()) return "Founder / Contact Name is required.";
    if (!form.email.trim()) return "Email address is required.";
    if (!form.phone.trim()) return "Phone number is required.";
    if (!form.udyamNumber.trim()) return "Udyam Registration Number is required.";
    if (!form.registrationDate) return "MSME Registration Date is required.";
    if (!form.businessType) return "Please select a Business Type.";
    if (!form.sector.trim()) return "Industry / Sector is required.";
    if (!form.productService.trim()) return "Product / Service Name is required.";
    if (!form.description.trim()) return "Business Description is required.";
    if (!form.businessStage) return "Please select the current Business Stage.";
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const error = getValidationError();
    if (error) {
      toast({ title: "Incomplete Details", description: error, variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        ...form,
        supportRequired,
      };

      const result = await msmeAPI.onboard(payload);
      if (result && result.msme) {
        setSuccessData(result.msme);
        toast({ title: "Registration Successful", description: "Your MSME profile has been onboarded." });
      } else {
        throw new Error("Failed to create MSME profile.");
      }
    } catch (err: any) {
      console.error(err);
      toast({
        title: "Registration Failed",
        description: err.message || "Failed to submit onboarding form. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading || checkingProfile) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground animate-pulse text-lg">Loading onboarding form...</p>
      </div>
    );
  }

  // Success view
  if (successData) {
    return (
      <div className="min-h-screen bg-background flex flex-col justify-between pt-[74px]">
        <Navbar />
        <div className="flex-1 flex items-center justify-center px-4 py-12">
          <Card className="w-full max-w-lg border-border shadow-2xl p-6 md:p-10 space-y-6 text-center rounded-3xl">
            <div className="w-16 h-16 bg-green-500/10 text-green-600 rounded-full flex items-center justify-center mx-auto border border-green-500/20">
              <CheckCircle2 size={36} />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl md:text-3xl font-extrabold text-foreground">Successfully Connected!</h1>
              <p className="text-sm text-muted-foreground">
                Your MSME startup profile has been linked to CMRIT Incubation Center.
              </p>
            </div>

            <div className="rounded-2xl bg-muted/50 border border-border p-5 text-left space-y-3 font-medium">
              <div className="flex justify-between border-b border-border/60 pb-2.5 text-sm">
                <span className="text-muted-foreground">MSME / Startup:</span>
                <span className="text-foreground font-bold">{successData.businessName}</span>
              </div>
              <div className="flex justify-between border-b border-border/60 pb-2.5 text-sm">
                <span className="text-muted-foreground">Udyam Registration:</span>
                <span className="text-foreground font-mono">{successData.udyamNumber}</span>
              </div>
              <div className="flex justify-between border-b border-border/60 pb-2.5 text-sm">
                <span className="text-muted-foreground">CMRIT Reference ID:</span>
                <span className="text-primary font-bold font-mono">{successData.referenceId}</span>
              </div>
              <div className="flex justify-between text-sm pt-0.5">
                <span className="text-muted-foreground">Profile Status:</span>
                <Badge variant="outline" className="bg-yellow-500/15 text-yellow-700 border-yellow-300 font-bold">
                  {successData.status}
                </Badge>
              </div>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              Our incubation board is reviewing your profile and onboarding details. You will receive updates shortly
              regarding your requests.
            </p>

            <Button
              onClick={async () => {
                // Pick up the new MSME role before opening the dashboard.
                await refreshUser();
                navigate("/msme/dashboard");
              }}
              size="lg"
              className="w-full rounded-xl font-bold py-6 text-base"
            >
              Go to Dashboard
            </Button>
          </Card>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pt-[74px] flex flex-col justify-between">
      <Navbar />

      <div className="flex-grow max-w-3xl w-full mx-auto px-4 py-8 md:py-12">
        <button
          onClick={() => navigate("/msme-hi")}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 transition-colors text-sm font-semibold"
        >
          <ArrowLeft size={16} /> Back to MSME – HI
        </button>

        <Card className="border-border shadow-xl rounded-3xl">
          <CardHeader className="space-y-2 border-b border-border/60 pb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Building2 size={20} />
              </div>
              <div>
                <CardTitle className="text-xl md:text-2xl font-extrabold text-foreground">Connect Your MSME</CardTitle>
                <CardDescription className="text-sm">
                  Link your startup with CMRIT Incubation Center for mentorship and resource tracking.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-8">
              {/* Section 1: Basic Details */}
              <div className="space-y-4">
                <h3 className="text-base font-bold text-primary flex items-center gap-2 border-b border-border pb-1.5">
                  <ShieldCheck size={18} /> Basic Registration Details
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="businessName">Business / Startup Name *</Label>
                    <Input
                      id="businessName"
                      placeholder="Enter business name"
                      value={form.businessName}
                      onChange={(e) => handleFieldChange("businessName", e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="founderName">Founder / Contact Name *</Label>
                    <Input
                      id="founderName"
                      placeholder="Founder full name"
                      value={form.founderName}
                      onChange={(e) => handleFieldChange("founderName", e.target.value)}
                      className="mt-1"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="email">Email Address *</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="you@business.com"
                      value={form.email}
                      onChange={(e) => handleFieldChange("email", e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="phone">Phone Number *</Label>
                    <Input
                      id="phone"
                      placeholder="10-digit number"
                      value={form.phone}
                      onChange={(e) => handleFieldChange("phone", e.target.value)}
                      className="mt-1"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2">
                    <Label htmlFor="udyamNumber">Udyam Registration Number *</Label>
                    <Input
                      id="udyamNumber"
                      placeholder="e.g. UDYAM-KA-00-1234567"
                      value={form.udyamNumber}
                      onChange={(e) => handleFieldChange("udyamNumber", e.target.value.toUpperCase())}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="registrationDate">Registration Date *</Label>
                    <Input
                      id="registrationDate"
                      type="date"
                      value={form.registrationDate}
                      onChange={(e) => handleFieldChange("registrationDate", e.target.value)}
                      className="mt-1"
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="businessType">Business Type *</Label>
                  <Select value={form.businessType} onValueChange={(v) => handleFieldChange("businessType", v)}>
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Select constitution type" />
                    </SelectTrigger>
                    <SelectContent>
                      {businessTypes.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Section 2: Business Stage & Product */}
              <div className="space-y-4">
                <h3 className="text-base font-bold text-primary flex items-center gap-2 border-b border-border pb-1.5">
                  <Cpu size={18} /> Business & Product details
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="sector">Industry / Sector *</Label>
                    <Input
                      id="sector"
                      placeholder="e.g. AgriTech, IoT, Healthcare"
                      value={form.sector}
                      onChange={(e) => handleFieldChange("sector", e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="productService">Product / Service Name *</Label>
                    <Input
                      id="productService"
                      placeholder="e.g. Smart Irrigation Valve"
                      value={form.productService}
                      onChange={(e) => handleFieldChange("productService", e.target.value)}
                      className="mt-1"
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="businessStage">Current Business Stage *</Label>
                  <Select value={form.businessStage} onValueChange={(v) => handleFieldChange("businessStage", v)}>
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Select business stage" />
                    </SelectTrigger>
                    <SelectContent>
                      {businessStages.map((stage) => (
                        <SelectItem key={stage} value={stage}>
                          {stage}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="description">Business Description *</Label>
                  <Textarea
                    id="description"
                    placeholder="Briefly describe what your business/startup does..."
                    rows={4}
                    value={form.description}
                    onChange={(e) => handleFieldChange("description", e.target.value)}
                    className="mt-1"
                  />
                </div>
              </div>

              {/* Section 3: Support Required */}
              <div className="space-y-4">
                <h3 className="text-base font-bold text-primary flex items-center gap-2 border-b border-border pb-1.5">
                  <Wrench size={18} /> Incubation Support Required
                </h3>

                <div>
                  <Label className="block mb-2 font-semibold">
                    Select support categories needed (Multiple options allowed):
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {supportOptions.map((opt) => (
                      <div
                        key={opt.id}
                        className="flex items-center space-x-2 border border-border p-3 rounded-xl bg-card hover:bg-accent transition-colors"
                      >
                        <Checkbox
                          id={opt.id}
                          checked={supportRequired.includes(opt.id)}
                          onCheckedChange={(checked) => handleSupportCheckboxChange(opt.id, !!checked)}
                        />
                        <label
                          htmlFor={opt.id}
                          className="text-sm font-medium leading-none cursor-pointer select-none text-foreground flex-1"
                        >
                          {opt.label}
                        </label>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2">
                  <Label htmlFor="supportDescription">Describe the support you currently need</Label>
                  <Textarea
                    id="supportDescription"
                    placeholder="Detail your exact technical requirements, hardware needs, lab accessibility, or student intern counts..."
                    rows={3}
                    value={form.supportDescription}
                    onChange={(e) => handleFieldChange("supportDescription", e.target.value)}
                    className="mt-1"
                  />
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full py-6 text-base font-bold rounded-xl gap-2 mt-4"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Connecting Startup..." : "Connect MSME & Request Support"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Footer />
    </div>
  );
};

import { Badge } from "@/components/ui/badge";

export default MsmeOnboard;
