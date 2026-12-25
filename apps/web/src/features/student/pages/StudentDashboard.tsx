import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  LogOut,
  Plus,
  Bell,
  AlertCircle,
  Clock,
  CheckCircle2,
  Calendar,
  Download,
  Lightbulb,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { ticketsAPI } from "@/features/tickets/api";
import { notificationsAPI } from "@/features/notifications/api";
import { bookingsAPI } from "@/features/bookings/api";
import { startupsAPI } from "@/features/startups/api";
import { jsPDF } from "jspdf";
import { useToast } from "@/hooks/use-toast";

type Ticket = {
  id: string;
  title: string;
  equipment: string;
  description: string;
  status: "open" | "in-progress" | "resolved";
  createdAt: string;
};

type Booking = {
  id: string;
  invoiceNumber: string;
  serviceName: string;
  fee: number;
  date: string;
  status: "pending" | "approved" | "rejected";
  paymentStatus: "pending" | "paid" | "failed";
  createdAt: string;
};

const statusConfig = {
  open: { label: "Open", icon: AlertCircle, color: "bg-yellow-500/15 text-yellow-700 border-yellow-300" },
  "in-progress": { label: "In Progress", icon: Clock, color: "bg-blue-500/15 text-blue-700 border-blue-300" },
  resolved: { label: "Resolved", icon: CheckCircle2, color: "bg-green-500/15 text-green-700 border-green-300" },
};

const bookingStatusConfig = {
  pending: { label: "Pending", icon: Clock, color: "bg-yellow-500/15 text-yellow-700 border-yellow-300" },
  approved: { label: "Approved", icon: CheckCircle2, color: "bg-green-500/15 text-green-700 border-green-300" },
  rejected: { label: "Rejected", icon: AlertCircle, color: "bg-destructive/15 text-destructive border-destructive/30" },
};

const paymentStatusConfig = {
  pending: { label: "Unpaid", color: "bg-yellow-500/10 text-yellow-600 border-yellow-200" },
  paid: { label: "Paid", color: "bg-green-500/10 text-green-600 border-green-200" },
  failed: { label: "Failed", color: "bg-red-500/10 text-red-600 border-red-200" },
};

const StudentDashboard = () => {
  const navigate = useNavigate();
  const { user, isLoading, logout } = useAuth();
  const { toast } = useToast();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [bookings, setBooking] = useState<Booking[]>([]);
  const [startupApp, setStartupApp] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState<"bookings" | "tickets" | "incubation">("bookings");
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      navigate("/login");
      return;
    }

    const refresh = async () => {
      if (document.hidden) return;
      try {
        const [ticketsRes, bookingsRes, unreadRes, startupRes] = await Promise.all([
          ticketsAPI.getMyTickets(),
          bookingsAPI.getMyBookings(),
          notificationsAPI.getUnreadCount(),
          startupsAPI.getMyApplication().catch(() => ({ application: null })),
        ]);

        const normalizedTickets: Ticket[] = (ticketsRes.tickets || []).map((t: any) => ({
          id: t._id || t.id,
          title: t.title,
          equipment: t.equipment,
          description: t.description,
          status: t.status,
          createdAt: t.createdAt,
        }));

        const normalizedBookings: Booking[] = (bookingsRes.bookings || []).map((b: any) => ({
          id: b._id || b.id,
          invoiceNumber: b.invoiceNumber,
          serviceName: b.serviceName,
          fee: b.fee,
          date: b.date,
          status: b.status,
          paymentStatus: b.paymentStatus,
          createdAt: b.createdAt,
        }));

        setTickets(normalizedTickets);
        setBooking(normalizedBookings);
        setStartupApp(startupRes?.application || null);
        setUnread(unreadRes.unreadCount || 0);
      } catch (error) {
        console.error("Failed to fetch dashboard data:", error);
      }
    };

    refresh();
    const interval = setInterval(refresh, 15000);
    return () => clearInterval(interval);
  }, [isLoading, user, navigate]);

  if (isLoading || !user) return null;

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const handleMarkRead = async () => {
    try {
      await notificationsAPI.markRead();
      setUnread(0);
    } catch (error) {
      console.error("Failed to mark notifications as read:", error);
    }
  };

  const downloadInvoice = (booking: Booking) => {
    try {
      const doc = new jsPDF();
      const invoiceNo = booking.invoiceNumber;
      const date = booking.date;
      const serviceName = booking.serviceName;
      const fee = booking.fee;
      const isCmrit = user.isCmritStudent;

      // Header Banner
      doc.setFillColor(79, 70, 229);
      doc.rect(0, 0, 210, 45, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(24);
      doc.setFont("helvetica", "bold");
      doc.text("CMRIT MakerSpace", 20, 22);
      doc.setFontSize(12);
      doc.setFont("helvetica", "normal");
      doc.text(`${serviceName} - Booking Invoice`, 20, 34);

      // Invoice metadata
      doc.setTextColor(60, 60, 60);
      doc.setFontSize(10);
      doc.text(`Invoice #: ${invoiceNo}`, 140, 55);
      doc.text(`Date: ${date}`, 140, 62);

      // Billing info
      doc.setFontSize(13);
      doc.setFont("helvetica", "bold");
      doc.text("Billed To", 20, 60);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      let y = 70;
      doc.text(`Name: ${user.name}`, 20, y);
      y += 8;
      doc.text(`Phone: ${user.phone || "N/A"}`, 20, y);
      y += 8;
      doc.text(`Email: ${user.email}`, 20, y);
      y += 8;
      if (isCmrit) {
        doc.text(`USN: ${user.usn || "N/A"}`, 20, y);
        y += 8;
        doc.text(`Branch: ${user.department || "N/A"}`, 20, y);
        y += 8;
      }
      doc.text(`Student Type: ${isCmrit ? "CMRIT Student" : "External"}`, 20, y);
      y += 16;

      // Table Header
      doc.setFillColor(243, 244, 246);
      doc.rect(20, y, 170, 10, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text("Description", 25, y + 7);
      doc.text("Qty", 120, y + 7);
      doc.text("Amount", 155, y + 7);
      y += 14;

      // Table Row
      doc.setFont("helvetica", "normal");
      doc.text(`${serviceName} Booking`, 25, y + 4);
      doc.text("1", 125, y + 4);
      doc.text(`Rs. ${fee}`, 155, y + 4);
      y += 10;
      doc.line(20, y, 190, y);
      y += 8;

      // Total
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("Total:", 120, y);
      doc.text(`Rs. ${fee}`, 155, y);
      y += 20;

      // Footer
      doc.setFont("helvetica", "italic");
      doc.setFontSize(9);
      doc.setTextColor(130, 130, 130);
      doc.text("Thank you for choosing CMRIT MakerSpace!", 20, y);
      doc.text("For queries, contact makerspace@cmrit.ac.in", 20, y + 6);

      const safeServiceName = serviceName.replace(/\s+/g, "_");
      doc.save(`CMRIT_${safeServiceName}_${invoiceNo}.pdf`);
      toast({ title: "Success", description: "Invoice downloaded successfully." });
    } catch (error) {
      console.error("Failed to generate PDF invoice:", error);
      toast({ title: "Error", description: "Failed to download invoice.", variant: "destructive" });
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="bg-primary text-primary-foreground py-4">
        <div className="max-w-5xl mx-auto px-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => navigate("/")} className="hover:opacity-80">
              <ArrowLeft size={22} />
            </button>
            <h1 className="text-xl font-bold">MakerSpace Dashboard</h1>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={handleMarkRead} className="relative hover:opacity-80">
              <Bell size={20} />
              {unread > 0 && (
                <span className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                  {unread}
                </span>
              )}
            </button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate("/student/report")}
              className="bg-black/20 text-white border-white/45 hover:bg-black/35 hover:text-white gap-1.5 shadow-sm"
            >
              <Plus size={16} /> Report Issue
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={handleLogout}
              className="bg-black/20 text-white border-white/45 hover:bg-black/35 hover:text-white gap-1.5 shadow-sm"
            >
              <LogOut size={16} /> Logout
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-8">
        <p className="text-muted-foreground mb-6">
          Welcome back, <span className="font-semibold text-foreground">{user.name}</span>! Track your equipment
          bookings and support requests below.
        </p>

        {/* Tab selection */}
        <div className="flex gap-2 border-b border-border pb-px mb-6">
          <button
            onClick={() => setActiveTab("bookings")}
            className={`px-4 py-2 text-sm font-semibold transition-all border-b-2 -mb-px ${
              activeTab === "bookings"
                ? "border-primary text-primary border-b-primary"
                : "border-transparent text-muted-foreground hover:text-foreground border-b-transparent"
            }`}
          >
            Booked Services ({bookings.length})
          </button>
          <button
            onClick={() => setActiveTab("tickets")}
            className={`px-4 py-2 text-sm font-semibold transition-all border-b-2 -mb-px ${
              activeTab === "tickets"
                ? "border-primary text-primary border-b-primary"
                : "border-transparent text-muted-foreground hover:text-foreground border-b-transparent"
            }`}
          >
            Support Tickets ({tickets.length})
          </button>
          <button
            onClick={() => setActiveTab("incubation")}
            className={`px-4 py-2 text-sm font-semibold transition-all border-b-2 -mb-px ${
              activeTab === "incubation"
                ? "border-primary text-primary border-b-primary"
                : "border-transparent text-muted-foreground hover:text-foreground border-b-transparent"
            }`}
          >
            Incubation {startupApp ? `(${startupApp.status})` : ""}
          </button>
        </div>

        {activeTab === "bookings" &&
          (bookings.length === 0 ? (
            <div className="text-center py-20 text-muted-foreground">
              <Calendar size={48} className="mx-auto mb-4 opacity-40" />
              <p className="text-lg font-medium">No bookings yet</p>
              <p className="text-sm mb-4">Book a 3D printing or equipment service to get started.</p>
              <Button onClick={() => navigate("/")} className="gap-2">
                Book a Service
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {bookings.map((b) => {
                const statusCfg = bookingStatusConfig[b.status] || bookingStatusConfig.pending;
                const payCfg = paymentStatusConfig[b.paymentStatus] || paymentStatusConfig.pending;
                const StatusIcon = statusCfg.icon;

                return (
                  <Card key={b.id} className="border-border">
                    <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-foreground text-lg leading-snug">{b.serviceName}</h3>
                          <Badge variant="outline" className="text-xs font-mono">
                            {b.invoiceNumber}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1.5 flex items-center gap-1.5">
                          <Calendar size={14} className="opacity-70" /> Booked on: {b.date}
                        </p>
                        <div className="flex items-center gap-3 mt-3 flex-wrap">
                          <div className="flex items-center gap-1 text-sm font-bold text-primary">₹{b.fee}</div>
                          <Badge className={`${statusCfg.color} border gap-1 text-xs px-2 py-0.5`}>
                            <StatusIcon size={12} /> {statusCfg.label}
                          </Badge>
                          <Badge variant="outline" className={`${payCfg.color} text-xs px-2 py-0.5`}>
                            {payCfg.label}
                          </Badge>
                        </div>
                      </div>
                      <div className="shrink-0 flex sm:flex-col items-stretch gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => downloadInvoice(b)}
                          className="gap-1.5 text-xs h-9 rounded-xl"
                        >
                          <Download size={14} /> Download Invoice
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ))}

        {activeTab === "tickets" &&
          (tickets.length === 0 ? (
            <div className="text-center py-20 text-muted-foreground">
              <AlertCircle size={48} className="mx-auto mb-4 opacity-40" />
              <p className="text-lg font-medium">No tickets yet</p>
              <p className="text-sm mb-4">Report an issue to get started.</p>
              <Button onClick={() => navigate("/student/report")} className="gap-2">
                <Plus size={16} /> Report Issue
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {tickets
                .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                .map((t) => {
                  const cfg = statusConfig[t.status];
                  const Icon = cfg.icon;
                  return (
                    <Card key={t.id} className="border-border">
                      <CardContent className="p-4 flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-foreground truncate">{t.title}</h3>
                          <p className="text-sm text-muted-foreground mt-0.5">{t.equipment}</p>
                          <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{t.description}</p>
                          <p className="text-xs text-muted-foreground mt-2">
                            {new Date(t.createdAt).toLocaleDateString()} · {new Date(t.createdAt).toLocaleTimeString()}
                          </p>
                        </div>
                        <Badge className={`${cfg.color} border gap-1 shrink-0`}>
                          <Icon size={12} /> {cfg.label}
                        </Badge>
                      </CardContent>
                    </Card>
                  );
                })}
            </div>
          ))}

        {activeTab === "incubation" &&
          (!startupApp ? (
            <div className="bg-card border rounded-2xl p-8 text-center space-y-4 shadow-sm">
              <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto border border-primary/20">
                <Lightbulb size={24} />
              </div>
              <h3 className="font-bold text-lg text-foreground">Apply for CMRIT Incubation</h3>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto leading-relaxed">
                Got a startup or budding idea? Turn it into a reality with mentorship, lab facilities and funding
                support from the CMRIT Incubation Center.
              </p>
              <Button
                onClick={() => navigate("/apply/startup")}
                className="px-6 py-4.5 rounded-xl font-bold gap-1.5 shadow"
              >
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
                <h4 className="font-bold text-foreground text-sm uppercase tracking-wide">
                  Application Tracking Progress
                </h4>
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
                <h4 className="font-bold text-foreground text-sm uppercase tracking-wide">
                  Incubation Status Timeline
                </h4>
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
                      {startupApp.formData.startupBasics?.tagline ||
                        startupApp.formData.ideaBasics?.elevatorPitch ||
                        "N/A"}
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
                      {startupApp.formData.founderInformation?.email ||
                        startupApp.formData.personalInfo?.email ||
                        "N/A"}
                    </p>
                    <p>
                      <span className="text-muted-foreground font-semibold">Phone:</span>{" "}
                      {startupApp.formData.founderInformation?.phone ||
                        startupApp.formData.personalInfo?.phone ||
                        "N/A"}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
};

export default StudentDashboard;
