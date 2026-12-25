import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Clock, CheckCircle2, AlertCircle, RefreshCw, Cpu, User, ShieldCheck, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { isAdminUser, isMsmeOwner } from "@/features/auth/user-helpers";
import { msmeAPI } from "@/features/msme/api";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

type SupportRequestType = {
  _id: string;
  category: string;
  description: string;
  expectedTimeline: string;
  priority: "low" | "medium" | "high";
  status: "Requested" | "Under Review" | "Assigned" | "In Progress" | "Completed";
  assignedTo: string;
  adminNotes: string;
  updates: Array<{ status: string; note: string; date: string; _id: string }>;
  createdAt: string;
};

const statusColors = {
  Requested: "bg-slate-500/15 text-slate-700 border-slate-300",
  "Under Review": "bg-yellow-500/15 text-yellow-700 border-yellow-300",
  Assigned: "bg-purple-500/15 text-purple-700 border-purple-300",
  "In Progress": "bg-blue-500/15 text-blue-700 border-blue-300",
  Completed: "bg-green-500/15 text-green-700 border-green-300",
};

const statusIcons = {
  Requested: Clock,
  "Under Review": AlertCircle,
  Assigned: User,
  "In Progress": RefreshCw,
  Completed: CheckCircle2,
};

const supportCategories = [
  "Infrastructure / Lab Access",
  "Product Prototyping",
  "Technology Support",
  "Software Development",
  "AI / ML Support",
  "IoT / Hardware Support",
  "Testing & Validation",
  "Funding / Grants",
  "Business & Marketing",
  "Legal / IP Support",
  "Government Schemes",
  "Industry Connections",
  "Student Interns / Talent",
  "Mentorship",
  "Other",
];

const MsmeDashboard = () => {
  const navigate = useNavigate();
  const { user, isLoading } = useAuth();
  const { toast } = useToast();

  const [msmeProfile, setMsmeProfile] = useState<any>(null);
  const [requests, setRequests] = useState<SupportRequestType[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  // New request dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newRequest, setNewRequest] = useState({
    category: "",
    description: "",
    expectedTimeline: "",
    priority: "medium",
  });

  // Timeline dialog state
  const [selectedRequest, setSelectedRequest] = useState<SupportRequestType | null>(null);
  const [timelineOpen, setTimelineOpen] = useState(false);

  const fetchMsmeData = async () => {
    try {
      const profileRes = await msmeAPI.getMyProfile();
      if (profileRes && profileRes.msme) {
        setMsmeProfile(profileRes.msme);

        // Fetch support requests
        const requestsRes = await msmeAPI.getSupportRequests(profileRes.msme._id);
        if (requestsRes && requestsRes.requests) {
          setRequests(requestsRes.requests);
        }
      } else {
        // No profile found but role is msme? Redirection to onboard
        navigate("/msme/onboard");
      }
    } catch (error) {
      console.error("Failed to fetch MSME dashboard data:", error);
      toast({ title: "Error", description: "Failed to load dashboard data.", variant: "destructive" });
      navigate("/msme/onboard");
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      navigate("/login");
      return;
    }
    if (!isMsmeOwner(user) && !isAdminUser(user)) {
      navigate("/msme/onboard");
      return;
    }

    fetchMsmeData();
  }, [user, isLoading, navigate]);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!newRequest.category || !newRequest.description.trim() || !newRequest.expectedTimeline.trim()) {
      toast({ title: "Validation Error", description: "Please fill all required fields.", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    try {
      await msmeAPI.createSupportRequest(msmeProfile._id, newRequest);
      toast({ title: "Request Submitted", description: "Your support request has been created successfully." });
      setNewRequest({ category: "", description: "", expectedTimeline: "", priority: "medium" });
      setDialogOpen(false);
      await fetchMsmeData();
    } catch (error) {
      toast({ title: "Submission Failed", description: "Failed to submit support request.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleViewTimeline = (req: SupportRequestType) => {
    setSelectedRequest(req);
    setTimelineOpen(true);
  };

  if (isLoading || loadingData) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground animate-pulse text-lg">Loading MSME dashboard...</p>
      </div>
    );
  }

  if (!msmeProfile) return null;

  return (
    <div className="min-h-screen bg-background pt-[74px] flex flex-col justify-between">
      <Navbar />

      <div className="flex-grow max-w-6xl w-full mx-auto px-4 py-8">
        {/* Header section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold text-foreground tracking-tight">{msmeProfile.businessName}</h1>
            <p className="text-sm text-muted-foreground">
              Connected with CMRIT Reference ID:{" "}
              <span className="font-bold text-primary font-mono">{msmeProfile.referenceId}</span>
            </p>
          </div>
          <div className="flex gap-3">
            <Button onClick={() => setDialogOpen(true)} className="gap-2 rounded-xl shadow-md">
              <Plus size={16} /> Request New Support
            </Button>
          </div>
        </div>

        {/* Info Grid */}
        <div className="grid gap-6 md:grid-cols-3 mb-8">
          {/* Business Profile Details Card */}
          <Card className="md:col-span-2 border-border shadow-md rounded-2xl">
            <CardHeader className="border-b border-border/60 pb-3">
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <Cpu size={18} className="text-primary" /> Startup / Business Profile
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 text-sm">
              <div>
                <span className="text-muted-foreground block">Founder / Contact:</span>
                <span className="font-semibold text-foreground">{msmeProfile.founderName}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Udyam Registration:</span>
                <span className="font-semibold text-foreground font-mono">{msmeProfile.udyamNumber}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Industry / Sector:</span>
                <span className="font-semibold text-foreground">{msmeProfile.sector}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Business Constitution:</span>
                <span className="font-semibold text-foreground">{msmeProfile.businessType}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Current Stage:</span>
                <span className="font-semibold text-foreground">{msmeProfile.businessStage}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Registration Date:</span>
                <span className="font-semibold text-foreground">
                  {new Date(msmeProfile.registrationDate).toLocaleDateString()}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Overall Status Card */}
          <Card className="border-border shadow-md rounded-2xl flex flex-col justify-between">
            <CardHeader className="border-b border-border/60 pb-3">
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <ShieldCheck size={18} className="text-primary" /> Onboarding Status
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6 flex flex-col items-center justify-center flex-grow space-y-4">
              <Badge
                className={`${msmeProfile.status === "Active" ? "bg-green-500/15 text-green-700 border-green-300" : "bg-yellow-500/15 text-yellow-700 border-yellow-300"} text-lg px-4 py-1.5 border font-bold rounded-xl`}
              >
                {msmeProfile.status}
              </Badge>
              <p className="text-xs text-center text-muted-foreground leading-relaxed">
                {msmeProfile.status === "Under Review"
                  ? "Your request is currently being reviewed by the CMRIT Incubation Cell committee. Keep track of status changes here."
                  : "Your MSME is verified as an active partner with CMRIT Incubation Center. You can request resources and assign student teams."}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Support Requests Section */}
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Wrench size={18} className="text-primary" /> Support Requests & Tracking
          </h2>

          {requests.length === 0 ? (
            <div className="text-center py-16 bg-card border border-border rounded-2xl text-muted-foreground shadow-sm">
              <AlertCircle size={40} className="mx-auto mb-3 opacity-30" />
              <p className="font-bold">No active support requests</p>
              <p className="text-xs mb-4">Click '+ Request New Support' to get incubator assistance.</p>
              <Button size="sm" onClick={() => setDialogOpen(true)}>
                <Plus size={14} className="mr-1" /> Create Request
              </Button>
            </div>
          ) : (
            <div className="bg-card border border-border shadow-md rounded-2xl overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category</TableHead>
                    <TableHead className="hidden md:table-cell">Priority</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="hidden sm:table-cell">Assigned To</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.map((req) => {
                    const statusCfg = statusColors[req.status] || "bg-slate-500/15 text-slate-700 border-slate-300";
                    const StatusIcon = statusIcons[req.status] || Clock;

                    return (
                      <TableRow key={req._id}>
                        <TableCell className="font-semibold">
                          <p className="text-foreground">{req.category}</p>
                          <p className="text-xs text-muted-foreground line-clamp-1 font-normal md:hidden">
                            {req.description}
                          </p>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <Badge
                            variant="outline"
                            className={`text-xs capitalize ${req.priority === "high" ? "border-destructive text-destructive" : ""}`}
                          >
                            {req.priority}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge className={`${statusCfg} border gap-1 text-xs font-semibold px-2 py-0.5`}>
                            <StatusIcon size={12} /> {req.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell text-sm">
                          {req.assignedTo || <span className="text-muted-foreground italic">Pending</span>}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleViewTimeline(req)}
                            className="text-xs rounded-xl"
                          >
                            Track Progress
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>

      {/* Request Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Request New Support</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRequestSubmit} className="space-y-4 py-2">
            <div>
              <Label htmlFor="reqCategory">Support Category *</Label>
              <Select
                value={newRequest.category}
                onValueChange={(v) => setNewRequest((prev) => ({ ...prev, category: v }))}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {supportCategories.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="reqPriority">Priority *</Label>
              <Select
                value={newRequest.priority}
                onValueChange={(v) => setNewRequest((prev) => ({ ...prev, priority: v }))}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select priority" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="reqTimeline">Expected Timeline *</Label>
              <Input
                id="reqTimeline"
                placeholder="e.g. Within 2 weeks, by end of month"
                value={newRequest.expectedTimeline}
                onChange={(e) => setNewRequest((prev) => ({ ...prev, expectedTimeline: e.target.value }))}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="reqDesc">Support Details / Description *</Label>
              <Textarea
                id="reqDesc"
                placeholder="Describe the assistance, mentoring, software stack or validation help needed in detail..."
                rows={4}
                value={newRequest.description}
                onChange={(e) => setNewRequest((prev) => ({ ...prev, description: e.target.value }))}
                className="mt-1"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Submitting..." : "Submit Request"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Timeline Dialog */}
      <Dialog open={timelineOpen} onOpenChange={setTimelineOpen}>
        <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
          {selectedRequest && (
            <>
              <DialogHeader>
                <DialogTitle className="text-xl font-bold">{selectedRequest.category}</DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">Timeline & Progress Tracking</p>
              </DialogHeader>
              <div className="space-y-6 py-4">
                {/* Brief description */}
                <div className="bg-muted/50 border border-border p-4 rounded-xl space-y-2">
                  <p className="text-xs font-bold text-muted-foreground uppercase">Details</p>
                  <p className="text-sm leading-relaxed text-foreground">{selectedRequest.description}</p>
                  <div className="flex gap-4 pt-1 text-xs text-muted-foreground">
                    <p>
                      Priority:{" "}
                      <span className="font-semibold text-foreground capitalize">{selectedRequest.priority}</span>
                    </p>
                    <p>
                      Assigned:{" "}
                      <span className="font-semibold text-foreground">
                        {selectedRequest.assignedTo || "Unassigned"}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Timeline */}
                <div className="space-y-4">
                  <p className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Activity Timeline</p>
                  <div className="relative border-l border-primary/20 ml-3.5 space-y-5">
                    {selectedRequest.updates.map((update) => {
                      const StepIcon = statusIcons[update.status as keyof typeof statusIcons] || Clock;
                      return (
                        <div key={update._id} className="relative pl-6">
                          {/* Dot indicator */}
                          <div className="absolute -left-3.5 top-0 w-7 h-7 rounded-full bg-background border-2 border-primary flex items-center justify-center text-primary shadow-sm">
                            <StepIcon size={12} />
                          </div>

                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-foreground">{update.status}</span>
                              <span className="text-[10px] text-muted-foreground font-semibold">
                                {new Date(update.date).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground leading-relaxed">{update.note}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Admin notes, if any */}
                {selectedRequest.adminNotes && (
                  <div className="border-t border-border/80 pt-4 space-y-1.5">
                    <p className="text-xs font-bold text-muted-foreground uppercase">Notes from Incubation Team</p>
                    <p className="text-sm text-foreground bg-yellow-500/5 border border-yellow-500/10 p-3 rounded-xl italic">
                      "{selectedRequest.adminNotes}"
                    </p>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button onClick={() => setTimelineOpen(false)}>Close Tracking</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
};

export default MsmeDashboard;
