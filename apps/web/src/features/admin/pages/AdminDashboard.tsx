import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  LogOut,
  Users,
  Trash2,
  Wrench,
  AlertCircle,
  Clock,
  CheckCircle2,
  CalendarPlus,
  Pencil,
  X,
  Plus,
  Package,
  Building2,
  ClipboardList,
  Lightbulb,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Card } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/features/auth/hooks/useAuth";
import campusBg from "@/assets/campus-bg.jpg";
import { eventsAPI } from "@/features/events/api";
import { ticketsAPI } from "@/features/tickets/api";
import { notificationsAPI } from "@/features/notifications/api";
import { inventoryAPI } from "@/features/inventory/api";
import { bookingsAPI } from "@/features/bookings/api";
import { uploadsAPI } from "@/features/uploads/api";
import { msmeAPI } from "@/features/msme/api";
import { resourcesAPI } from "@/features/resources/api";
import { startupsAPI } from "@/features/startups/api";
import { type Ticket } from "@/features/tickets/types";
import { type CampusEvent } from "@/features/events/types";
import { type InventoryItem } from "@/features/inventory/types";

interface Booking {
  id: string;
  name: string;
  phone: string;
  email: string;
  isCmrit: boolean;
  usn?: string;
  branch?: string;
  service: string;
  fee: number;
  date: string;
}

const statusConfig = {
  open: { label: "Open", icon: AlertCircle, color: "bg-yellow-500/15 text-yellow-700 border-yellow-300" },
  "in-progress": { label: "In Progress", icon: Clock, color: "bg-blue-500/15 text-blue-700 border-blue-300" },
  resolved: { label: "Resolved", icon: CheckCircle2, color: "bg-green-500/15 text-green-700 border-green-300" },
};

const emptyEvent = { date: "", title: "", desc: "", time: "", venue: "", image: "" };
const emptyEquipment = { name: "", description: "", fee: 0, cmritFee: 0, quantity: 1, available: 1 };

const AdminDashboard = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { toast } = useToast();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [activeTab, setActiveTab] = useState<
    "bookings" | "tickets" | "events" | "inventory" | "msme" | "resources" | "startups"
  >("bookings");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [adminUnread, setAdminUnread] = useState(0);

  // Startup Application states
  const [startupApps, setStartupApps] = useState<any[]>([]);
  const [selectedApp, setSelectedApp] = useState<any | null>(null);
  const [appDetailsOpen, setAppDetailsOpen] = useState(false);
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [publishingDialogOpen, setPublishingDialogOpen] = useState(false);
  const [appSearch, setAppSearch] = useState("");
  const [appStageFilter, setAppStageFilter] = useState("all");
  const [appTypeFilter, setAppTypeFilter] = useState("all");
  const [appStatusFilter, setAppStatusFilter] = useState("all");
  const [statusForm, setStatusForm] = useState({ status: "Submitted", note: "" });
  const [notesForm, setNotesForm] = useState({ adminNotes: "", assignedTo: "" });
  const [publishForm, setPublishForm] = useState<any>({
    published: false,
    publishedCategory: "Student",
    publicProfile: {
      logo: "",
      startupName: "",
      founder: "",
      sector: "",
      shortDescription: "",
      problem: "",
      solution: "",
      website: "",
      socialLinks: [],
      currentStage: "",
      incubationInfo: "",
    },
  });

  // Resource states
  const [resources, setResources] = useState<any[]>([]);
  const [selectedResource, setSelectedResource] = useState<any | null>(null);
  const [resourceDialogOpen, setResourceDialogOpen] = useState(false);
  const [isUploadingResourceFile, setIsUploadingResourceFile] = useState(false);
  const [resourceForm, setResourceForm] = useState({
    title: "",
    shortDescription: "",
    description: "",
    category: "Government Schemes & Grants",
    type: "PDF",
    tags: "",
    fileUrl: "",
    externalUrl: "",
    videoUrl: "",
    thumbnail: "",
    author: "",
    organization: "",
    status: "Draft",
    featured: false,
  });
  const [resourceSearch, setResourceSearch] = useState("");
  const [resourceCategoryFilter, setResourceCategoryFilter] = useState("all");
  const [resourceTypeFilter, setResourceTypeFilter] = useState("all");
  const [resourceStatusFilter, setResourceStatusFilter] = useState("all");

  // MSME states
  const [msmes, setMsmes] = useState<any[]>([]);
  const [selectedMsme, setSelectedMsme] = useState<any | null>(null);
  const [msmeDetailsOpen, setMsmeDetailsOpen] = useState(false);
  const [msmeSearch, setMsmeSearch] = useState("");
  const [msmeStatusFilter, setMsmeStatusFilter] = useState("all");
  const [msmeStageFilter, setMsmeStageFilter] = useState("all");
  const [msmeRequests, setMsmeRequests] = useState<any[]>([]);

  // Support request update dialog states
  const [selectedRequest, setSelectedRequest] = useState<any | null>(null);
  const [requestUpdateDialogOpen, setRequestUpdateDialogOpen] = useState(false);
  const [requestUpdateForm, setRequestUpdateForm] = useState({
    status: "",
    assignedTo: "",
    adminNotes: "",
    timelineNote: "",
  });

  // Event dialog state
  const [eventDialogOpen, setEventDialogOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CampusEvent | null>(null);
  const [eventForm, setEventForm] = useState(emptyEvent);
  const [isUploadingEventImage, setIsUploadingEventImage] = useState(false);

  // Inventory dialog state
  const [invDialogOpen, setInvDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [invForm, setInvForm] = useState(emptyEquipment);

  const fetchTickets = async () => {
    const ticketsRes = await ticketsAPI.getAll();
    const normalizedTickets: Ticket[] = (ticketsRes.tickets || []).map((t: any) => ({
      id: t._id || t.id,
      userId: t.userId?._id || t.userId,
      userName: t.userName,
      userEmail: t.userEmail,
      equipment: t.equipment,
      title: t.title,
      description: t.description,
      status: t.status,
      assignedTo: t.assignedTo || "",
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    }));
    setTickets(normalizedTickets);
  };

  const fetchBookings = async () => {
    const bookingsRes = await bookingsAPI.getAll();
    const normalizedBookings: Booking[] = (bookingsRes.bookings || []).map((b: any) => ({
      id: b._id || b.id,
      name: b.name || b.userId?.name || "Unknown",
      phone: b.phone || b.userId?.phone || "—",
      email: b.email || b.userId?.email || "—",
      isCmrit: !!b.isCmritStudent,
      usn: b.usn || "",
      branch: b.branch || "",
      service: b.serviceName,
      fee: b.fee,
      date: b.date,
    }));
    setBookings(normalizedBookings);
  };

  const fetchEvents = async () => {
    const eventsRes = await eventsAPI.getAll();
    const normalizedEvents: CampusEvent[] = (eventsRes.events || []).map((ev: any) => ({
      id: ev._id || ev.id,
      date: ev.date,
      title: ev.title,
      desc: ev.description || ev.desc || "",
      time: ev.time,
      venue: ev.venue,
      image: ev.image || "",
    }));
    setEvents(normalizedEvents);
  };

  const fetchInventory = async () => {
    const inventoryRes = await inventoryAPI.getAll();
    const normalizedInventory: InventoryItem[] = (inventoryRes.inventory || []).map((item: any) => ({
      id: item._id || item.id,
      name: item.name,
      description: item.description,
      fee: item.fee,
      cmritFee: item.cmritFee,
      quantity: item.quantity,
      available: item.available,
      image: item.image,
    }));
    setInventory(normalizedInventory);
  };

  const fetchMsmes = async () => {
    try {
      const res = await msmeAPI.getAll();
      if (res && res.msmes) {
        setMsmes(res.msmes);
      }
    } catch (error) {
      console.error("Failed to fetch MSMEs:", error);
    }
  };

  const fetchAdminResources = async () => {
    try {
      const res = await resourcesAPI.getAdminAll();
      if (res && res.resources) {
        setResources(res.resources);
      }
    } catch (error) {
      console.error("Failed to fetch resources:", error);
    }
  };

  const refreshActiveTabData = async () => {
    const unreadPromise = notificationsAPI.getUnreadCount();

    await Promise.all([
      fetchBookings().catch((err) => console.error("Bookings fetch error:", err)),
      fetchTickets().catch((err) => console.error("Tickets fetch error:", err)),
      fetchEvents().catch((err) => console.error("Events fetch error:", err)),
      fetchInventory().catch((err) => console.error("Inventory fetch error:", err)),
      fetchMsmes().catch((err) => console.error("MSMEs fetch error:", err)),
      fetchAdminResources().catch((err) => console.error("Resources fetch error:", err)),
      fetchAdminStartups().catch((err) => console.error("Startups fetch error:", err)),
    ]);

    const unreadRes = await unreadPromise;
    setAdminUnread(unreadRes.unreadCount || 0);
  };

  const fetchAdminStartups = async () => {
    try {
      const res = await startupsAPI.getAdminAll();
      if (res && res.applications) {
        setStartupApps(res.applications);
      }
    } catch (error) {
      console.error("Failed to fetch startups:", error);
    }
  };

  // Access is checked by the RequireAdmin route guard.
  useEffect(() => {
    const refresh = async () => {
      if (document.hidden) return;
      try {
        await refreshActiveTabData();
      } catch (error) {
        console.error("Failed to fetch admin data:", error);
      }
    };
    refresh();
    const interval = setInterval(refresh, 15000);
    return () => clearInterval(interval);
  }, [navigate, activeTab]);

  const handleLogout = async () => {
    await logout();
    navigate("/admin/login");
  };
  const handleClear = () => {
    localStorage.removeItem("cmrit_bookings");
    setBookings([]);
  };

  const handleStatusChange = async (ticketId: string, newStatus: Ticket["status"]) => {
    try {
      await ticketsAPI.updateStatus(ticketId, { status: newStatus });
      await fetchTickets();
    } catch (error) {
      toast({ title: "Failed to update ticket", variant: "destructive" });
    }
  };

  const filteredTickets = statusFilter === "all" ? tickets : tickets.filter((t) => t.status === statusFilter);

  // Event handlers
  const openAddEvent = () => {
    setEditingEvent(null);
    setEventForm(emptyEvent);
    setEventDialogOpen(true);
  };
  const openEditEvent = (ev: CampusEvent) => {
    setEditingEvent(ev);
    setEventForm({
      date: ev.date,
      title: ev.title,
      desc: ev.desc,
      time: ev.time,
      venue: ev.venue,
      image: ev.image || "",
    });
    setEventDialogOpen(true);
  };

  const handleEventImageUpload = async (file?: File) => {
    if (!file) return;
    try {
      setIsUploadingEventImage(true);
      const uploadRes = await uploadsAPI.uploadEventImage(file);
      setEventForm((prev) => ({ ...prev, image: uploadRes.url || "" }));
      toast({ title: "Image uploaded" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to upload image";
      toast({ title: "Upload failed", description: message, variant: "destructive" });
    } finally {
      setIsUploadingEventImage(false);
    }
  };

  const handleSaveEvent = async () => {
    if (isUploadingEventImage) {
      toast({ title: "Please wait", description: "Image upload is still in progress." });
      return;
    }

    if (!eventForm.title.trim() || !eventForm.date.trim() || !eventForm.time.trim() || !eventForm.venue.trim()) {
      toast({ title: "Please fill all required fields", variant: "destructive" });
      return;
    }

    try {
      const payload = {
        title: eventForm.title,
        description: eventForm.desc,
        date: eventForm.date,
        time: eventForm.time,
        venue: eventForm.venue,
        image: eventForm.image,
      };

      if (editingEvent) {
        await eventsAPI.update(editingEvent.id, payload);
        toast({ title: "Event updated!" });
      } else {
        await eventsAPI.create(payload);
        toast({ title: "Event created!" });
      }

      await fetchEvents();
      setEventDialogOpen(false);
    } catch (error) {
      toast({ title: "Failed to save event", variant: "destructive" });
    }
  };
  const handleDeleteEvent = async (id: string) => {
    try {
      await eventsAPI.delete(id);
      await fetchEvents();
      toast({ title: "Event deleted" });
    } catch (error) {
      toast({ title: "Failed to delete event", variant: "destructive" });
    }
  };

  const handleSaveInventory = async () => {
    if (!invForm.name.trim()) {
      toast({ title: "Please enter equipment name", variant: "destructive" });
      return;
    }

    try {
      if (editingItem) {
        await inventoryAPI.update(editingItem.id, invForm);
        toast({ title: "Equipment updated!" });
      } else {
        await inventoryAPI.add({ ...invForm, category: "general" });
        toast({ title: "Equipment added!" });
      }
      await fetchInventory();
      setInvDialogOpen(false);
    } catch (error) {
      toast({ title: "Failed to save equipment", variant: "destructive" });
    }
  };

  const handleDeleteInventory = async (id: string) => {
    try {
      await inventoryAPI.delete(id);
      await fetchInventory();
      toast({ title: "Equipment deleted" });
    } catch (error) {
      toast({ title: "Failed to delete equipment", variant: "destructive" });
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="bg-primary text-primary-foreground py-4">
        <div className="max-w-6xl mx-auto px-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => navigate("/")} className="hover:opacity-80 transition-opacity">
              <ArrowLeft size={22} />
            </button>
            <div className="flex items-center gap-2">
              <Users size={24} />
              <h1 className="text-xl font-bold">Admin Dashboard</h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/admin/users")}
              className="bg-transparent text-primary-foreground border-primary-foreground/30 hover:bg-primary-foreground/10 hover:text-primary-foreground"
            >
              <Users size={16} className="mr-1" /> Users
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleClear}
              className="bg-transparent text-primary-foreground border-primary-foreground/30 hover:bg-primary-foreground/10 hover:text-primary-foreground"
            >
              <Trash2 size={16} className="mr-1" /> Clear Bookings
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="bg-transparent text-primary-foreground border-primary-foreground/30 hover:bg-primary-foreground/10 hover:text-primary-foreground"
            >
              <LogOut size={16} className="mr-1" /> Logout
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-6">
        {/* Tabs */}
        <div className="flex gap-2 mb-6 flex-wrap">
          <Button
            variant={activeTab === "bookings" ? "default" : "outline"}
            onClick={() => setActiveTab("bookings")}
            className="gap-2"
          >
            <Users size={16} /> Bookings ({bookings.length})
          </Button>
          <Button
            variant={activeTab === "tickets" ? "default" : "outline"}
            onClick={async () => {
              setActiveTab("tickets");
              await notificationsAPI.markRead();
              setAdminUnread(0);
            }}
            className="gap-2 relative"
          >
            <Wrench size={16} /> Tickets ({tickets.length})
            {adminUnread > 0 && (
              <span className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center">
                {adminUnread}
              </span>
            )}
          </Button>
          <Button
            variant={activeTab === "events" ? "default" : "outline"}
            onClick={() => setActiveTab("events")}
            className="gap-2"
          >
            <CalendarPlus size={16} /> Events ({events.length})
          </Button>
          <Button
            variant={activeTab === "inventory" ? "default" : "outline"}
            onClick={() => setActiveTab("inventory")}
            className="gap-2"
          >
            <Package size={16} /> Inventory ({inventory.length})
          </Button>
          <Button
            variant={activeTab === "msme" ? "default" : "outline"}
            onClick={() => setActiveTab("msme")}
            className="gap-2"
          >
            <Building2 size={16} /> MSME ({msmes.length})
          </Button>
          <Button
            variant={activeTab === "resources" ? "default" : "outline"}
            onClick={() => setActiveTab("resources")}
            className="gap-2"
          >
            <ClipboardList size={16} /> Resources ({resources.length})
          </Button>
          <Button
            variant={activeTab === "startups" ? "default" : "outline"}
            onClick={() => setActiveTab("startups")}
            className="gap-2"
          >
            <Lightbulb size={16} /> Startups ({startupApps.length})
          </Button>
        </div>

        {/* Bookings Tab */}
        {activeTab === "bookings" && (
          <>
            {bookings.length === 0 ? (
              <div className="text-center py-20 text-muted-foreground">
                <Users size={48} className="mx-auto mb-4 opacity-40" />
                <p className="text-lg font-medium">No bookings yet</p>
              </div>
            ) : (
              <div className="bg-card rounded-xl border border-border shadow overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Service</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>USN</TableHead>
                      <TableHead>Branch</TableHead>
                      <TableHead>Fee</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {bookings.map((b) => (
                      <TableRow key={b.id}>
                        <TableCell className="text-sm whitespace-nowrap">{b.date}</TableCell>
                        <TableCell className="font-medium">{b.name}</TableCell>
                        <TableCell>{b.phone}</TableCell>
                        <TableCell>{b.email}</TableCell>
                        <TableCell>{b.service}</TableCell>
                        <TableCell>
                          <Badge variant={b.isCmrit ? "default" : "secondary"}>
                            {b.isCmrit ? "CMRIT" : "External"}
                          </Badge>
                        </TableCell>
                        <TableCell>{b.usn || "—"}</TableCell>
                        <TableCell>{b.branch || "—"}</TableCell>
                        <TableCell className="font-semibold">₹{b.fee}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </>
        )}

        {/* Tickets Tab */}
        {activeTab === "tickets" && (
          <>
            <div className="flex items-center gap-3 mb-4">
              <span className="text-sm font-medium text-muted-foreground">Filter:</span>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="in-progress">In Progress</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {filteredTickets.length === 0 ? (
              <div className="text-center py-20 text-muted-foreground">
                <Wrench size={48} className="mx-auto mb-4 opacity-40" />
                <p className="text-lg font-medium">No tickets found</p>
              </div>
            ) : (
              <div className="bg-card rounded-xl border border-border shadow overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Created</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Equipment</TableHead>
                      <TableHead>User</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Assign To</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTickets
                      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                      .map((t) => {
                        const cfg = statusConfig[t.status];
                        const Icon = cfg.icon;
                        return (
                          <TableRow key={t.id}>
                            <TableCell className="text-sm whitespace-nowrap">
                              {new Date(t.createdAt).toLocaleDateString()}
                            </TableCell>
                            <TableCell>
                              <p className="font-medium">{t.title}</p>
                              <p className="text-xs text-muted-foreground line-clamp-1">{t.description}</p>
                            </TableCell>
                            <TableCell className="text-sm">{t.equipment}</TableCell>
                            <TableCell className="font-medium">{t.userName}</TableCell>
                            <TableCell className="text-sm">{t.userEmail}</TableCell>
                            <TableCell>
                              <Badge className={`${cfg.color} border gap-1`}>
                                <Icon size={12} /> {cfg.label}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Input
                                placeholder="Staff name"
                                defaultValue={t.assignedTo || ""}
                                className="h-8 text-xs w-28"
                                onBlur={async (e) => {
                                  try {
                                    await ticketsAPI.updateStatus(t.id, {
                                      status: t.status,
                                      assignedTo: e.target.value,
                                    });
                                    await fetchTickets();
                                  } catch (error) {
                                    toast({ title: "Failed to assign ticket", variant: "destructive" });
                                  }
                                }}
                              />
                            </TableCell>
                            <TableCell>
                              <Select
                                value={t.status}
                                onValueChange={(val) => handleStatusChange(t.id, val as Ticket["status"])}
                              >
                                <SelectTrigger className="h-8 text-xs w-32">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="open">Open</SelectItem>
                                  <SelectItem value="in-progress">In Progress</SelectItem>
                                  <SelectItem value="resolved">Resolved</SelectItem>
                                </SelectContent>
                              </Select>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </div>
            )}
          </>
        )}

        {/* Events Tab */}
        {activeTab === "events" && (
          <>
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-muted-foreground">Manage campus events displayed on the homepage.</p>
              <Button onClick={openAddEvent} className="gap-2">
                <Plus size={16} /> Add Event
              </Button>
            </div>

            {events.length === 0 ? (
              <div className="text-center py-20 text-muted-foreground">
                <CalendarPlus size={48} className="mx-auto mb-4 opacity-40" />
                <p className="text-lg font-medium">No events yet</p>
                <p className="text-sm mb-4">Create your first campus event.</p>
                <Button onClick={openAddEvent} className="gap-2">
                  <Plus size={16} /> Add Event
                </Button>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {events.map((ev) => (
                  <div key={ev.id} className="bg-card rounded-xl border border-border shadow p-5 space-y-3">
                    <div className="rounded-lg overflow-hidden border border-border aspect-video">
                      <img src={ev.image || campusBg} alt={ev.title} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex items-start justify-between">
                      <Badge variant="secondary" className="text-xs">
                        {ev.date}
                      </Badge>
                      <div className="flex gap-1">
                        <button
                          onClick={() => openEditEvent(ev)}
                          className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => handleDeleteEvent(ev.id)}
                          className="p-1.5 rounded-md hover:bg-destructive/10 transition-colors text-muted-foreground hover:text-destructive"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                    <h3 className="font-bold text-foreground">{ev.title}</h3>
                    <p className="text-sm text-muted-foreground">{ev.desc}</p>
                    <div className="text-xs text-muted-foreground space-y-1">
                      <p>🕐 {ev.time}</p>
                      <p>📍 {ev.venue}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Add/Edit Event Dialog */}
            <Dialog open={eventDialogOpen} onOpenChange={setEventDialogOpen}>
              <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>{editingEvent ? "Edit Event" : "Add New Event"}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div>
                    <Label>Event Title *</Label>
                    <Input
                      placeholder="e.g. Hackathon 2026"
                      value={eventForm.title}
                      onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Date *</Label>
                    <Input
                      placeholder="e.g. Aug 18 2026"
                      value={eventForm.date}
                      onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Time *</Label>
                    <Input
                      placeholder="e.g. 09:00 AM - 06:00 PM"
                      value={eventForm.time}
                      onChange={(e) => setEventForm({ ...eventForm, time: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Venue *</Label>
                    <Input
                      placeholder="e.g. Main Auditorium"
                      value={eventForm.venue}
                      onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Description</Label>
                    <Textarea
                      placeholder="Brief description of the event"
                      value={eventForm.desc}
                      onChange={(e) => setEventForm({ ...eventForm, desc: e.target.value })}
                      className="mt-1"
                      rows={3}
                    />
                  </div>
                  <div>
                    <Label>Event Image URL</Label>
                    <Input
                      placeholder="https://example.com/event-image.jpg"
                      value={eventForm.image}
                      onChange={(e) => setEventForm({ ...eventForm, image: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Or Upload Image</Label>
                    <Input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleEventImageUpload(e.target.files?.[0])}
                      className="mt-1"
                      disabled={isUploadingEventImage}
                    />
                    {isUploadingEventImage && <p className="mt-1 text-xs text-muted-foreground">Uploading image...</p>}
                  </div>
                  {eventForm.image && (
                    <div className="rounded-lg overflow-hidden border border-border">
                      <img src={eventForm.image} alt="Event preview" className="w-full h-36 object-cover" />
                    </div>
                  )}
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setEventDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleSaveEvent} disabled={isUploadingEventImage}>
                    {editingEvent ? "Save Changes" : "Create Event"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}

        {/* Inventory Tab */}
        {activeTab === "inventory" && (
          <>
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-muted-foreground">Manage hardware equipment available for booking.</p>
              <Button
                onClick={() => {
                  setEditingItem(null);
                  setInvForm(emptyEquipment);
                  setInvDialogOpen(true);
                }}
                className="gap-2"
              >
                <Plus size={16} /> Add Equipment
              </Button>
            </div>

            {inventory.length === 0 ? (
              <div className="text-center py-20 text-muted-foreground">
                <Package size={48} className="mx-auto mb-4 opacity-40" />
                <p className="text-lg font-medium">No equipment yet</p>
                <Button
                  onClick={() => {
                    setEditingItem(null);
                    setInvForm(emptyEquipment);
                    setInvDialogOpen(true);
                  }}
                  className="gap-2 mt-4"
                >
                  <Plus size={16} /> Add Equipment
                </Button>
              </div>
            ) : (
              <div className="bg-card rounded-xl border border-border shadow overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Fee (Ext)</TableHead>
                      <TableHead>Fee (CMRIT)</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead>Available</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inventory.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">{item.name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate">
                          {item.description}
                        </TableCell>
                        <TableCell>₹{item.fee}</TableCell>
                        <TableCell>₹{item.cmritFee}</TableCell>
                        <TableCell>{item.quantity}</TableCell>
                        <TableCell>
                          <Badge variant={item.available > 0 ? "default" : "destructive"}>{item.available}</Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <button
                              onClick={() => {
                                setEditingItem(item);
                                setInvForm({
                                  name: item.name,
                                  description: item.description,
                                  fee: item.fee,
                                  cmritFee: item.cmritFee,
                                  quantity: item.quantity,
                                  available: item.available,
                                });
                                setInvDialogOpen(true);
                              }}
                              className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              onClick={() => {
                                handleDeleteInventory(item.id);
                              }}
                              className="p-1.5 rounded-md hover:bg-destructive/10 transition-colors text-muted-foreground hover:text-destructive"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            <Dialog open={invDialogOpen} onOpenChange={setInvDialogOpen}>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>{editingItem ? "Edit Equipment" : "Add New Equipment"}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div>
                    <Label>Equipment Name *</Label>
                    <Input
                      placeholder="e.g. Arduino Kit"
                      value={invForm.name}
                      onChange={(e) => setInvForm({ ...invForm, name: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Description</Label>
                    <Textarea
                      placeholder="Brief description"
                      value={invForm.description}
                      onChange={(e) => setInvForm({ ...invForm, description: e.target.value })}
                      className="mt-1"
                      rows={2}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>External Fee (₹) *</Label>
                      <Input
                        type="number"
                        value={invForm.fee}
                        onChange={(e) => setInvForm({ ...invForm, fee: Number(e.target.value) })}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>CMRIT Fee (₹) *</Label>
                      <Input
                        type="number"
                        value={invForm.cmritFee}
                        onChange={(e) => setInvForm({ ...invForm, cmritFee: Number(e.target.value) })}
                        className="mt-1"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Total Quantity *</Label>
                      <Input
                        type="number"
                        value={invForm.quantity}
                        onChange={(e) => setInvForm({ ...invForm, quantity: Number(e.target.value) })}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Available *</Label>
                      <Input
                        type="number"
                        value={invForm.available}
                        onChange={(e) => setInvForm({ ...invForm, available: Number(e.target.value) })}
                        className="mt-1"
                      />
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setInvDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleSaveInventory}>{editingItem ? "Save Changes" : "Add Equipment"}</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}

        {/* MSME Tab */}
        {activeTab === "msme" && (
          <>
            {/* MSME statistics banner */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <Card className="p-4 border-border shadow-sm flex flex-col justify-between">
                <span className="text-xs text-muted-foreground uppercase font-bold text-slate-500">Total MSMEs</span>
                <span className="text-3xl font-extrabold text-foreground">{msmes.length}</span>
              </Card>
              <Card className="p-4 border-border shadow-sm flex flex-col justify-between">
                <span className="text-xs text-muted-foreground uppercase font-bold text-slate-500">Under Review</span>
                <span className="text-3xl font-extrabold text-yellow-600">
                  {msmes.filter((m) => m.status === "Under Review").length}
                </span>
              </Card>
              <Card className="p-4 border-border shadow-sm flex flex-col justify-between">
                <span className="text-xs text-muted-foreground uppercase font-bold text-slate-500">Active MSMEs</span>
                <span className="text-3xl font-extrabold text-green-600">
                  {msmes.filter((m) => m.status === "Active").length}
                </span>
              </Card>
              <Card className="p-4 border-border shadow-sm flex flex-col justify-between">
                <span className="text-xs text-muted-foreground uppercase font-bold text-slate-500">
                  On Hold / Completed
                </span>
                <span className="text-3xl font-extrabold text-purple-600">
                  {msmes.filter((m) => m.status === "On Hold" || m.status === "Completed").length}
                </span>
              </Card>
            </div>

            {/* MSME list, search & filters */}
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between mb-4">
              <Input
                placeholder="Search MSME by business or founder..."
                value={msmeSearch}
                onChange={(e) => setMsmeSearch(e.target.value)}
                className="w-full sm:max-w-xs"
              />
              <div className="flex gap-2 w-full sm:w-auto">
                <Select value={msmeStatusFilter} onValueChange={setMsmeStatusFilter}>
                  <SelectTrigger className="w-full sm:w-36">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="Under Review">Under Review</SelectItem>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="On Hold">On Hold</SelectItem>
                    <SelectItem value="Completed">Completed</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={msmeStageFilter} onValueChange={setMsmeStageFilter}>
                  <SelectTrigger className="w-full sm:w-40">
                    <SelectValue placeholder="Stage" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Stages</SelectItem>
                    <SelectItem value="Idea">Idea</SelectItem>
                    <SelectItem value="Prototype">Prototype</SelectItem>
                    <SelectItem value="Early Revenue">Early Revenue</SelectItem>
                    <SelectItem value="Growing">Growing</SelectItem>
                    <SelectItem value="Established">Established</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* MSMEs Table */}
            {msmes.length === 0 ? (
              <div className="text-center py-20 text-muted-foreground bg-card rounded-2xl border">
                <Building2 size={48} className="mx-auto mb-4 opacity-30" />
                <p className="font-bold">No MSME requests onboarded yet.</p>
              </div>
            ) : (
              <div className="bg-card rounded-xl border border-border shadow overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Business Name</TableHead>
                      <TableHead>Founder</TableHead>
                      <TableHead>Sector</TableHead>
                      <TableHead>Udyam Number</TableHead>
                      <TableHead>Stage</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {msmes
                      .filter((m) => {
                        const matchesSearch =
                          m.businessName.toLowerCase().includes(msmeSearch.toLowerCase()) ||
                          m.founderName.toLowerCase().includes(msmeSearch.toLowerCase());
                        const matchesStatus = msmeStatusFilter === "all" || m.status === msmeStatusFilter;
                        const matchesStage = msmeStageFilter === "all" || m.businessStage === msmeStageFilter;
                        return matchesSearch && matchesStatus && matchesStage;
                      })
                      .map((m) => (
                        <TableRow key={m._id}>
                          <TableCell className="font-bold">{m.businessName}</TableCell>
                          <TableCell>{m.founderName}</TableCell>
                          <TableCell>{m.sector}</TableCell>
                          <TableCell className="font-mono text-xs">{m.udyamNumber}</TableCell>
                          <TableCell>{m.businessStage}</TableCell>
                          <TableCell>
                            <Badge
                              className={
                                m.status === "Active"
                                  ? "bg-green-500/15 text-green-700 border-green-300"
                                  : m.status === "Under Review"
                                    ? "bg-yellow-500/15 text-yellow-700 border-yellow-300"
                                    : "bg-slate-500/15 text-slate-700 border-slate-300"
                              }
                            >
                              {m.status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                setSelectedMsme(m);
                                setMsmeDetailsOpen(true);
                                // Fetch support requests
                                try {
                                  const reqsRes = await msmeAPI.getSupportRequests(m._id);
                                  if (reqsRes && reqsRes.requests) {
                                    setMsmeRequests(reqsRes.requests);
                                  }
                                } catch (e) {
                                  console.error(e);
                                }
                              }}
                              className="rounded-xl"
                            >
                              View Details
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {/* MSME Details Dialog */}
            <Dialog open={msmeDetailsOpen} onOpenChange={setMsmeDetailsOpen}>
              <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                {selectedMsme && (
                  <>
                    <DialogHeader>
                      <DialogTitle className="text-xl font-extrabold">{selectedMsme.businessName}</DialogTitle>
                      <p className="text-xs text-muted-foreground">
                        Reference ID:{" "}
                        <span className="font-bold text-primary font-mono">{selectedMsme.referenceId}</span>
                      </p>
                    </DialogHeader>

                    <div className="space-y-6 py-4">
                      {/* Section 1: Info Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-muted/30 border border-border p-4 rounded-xl">
                        <div>
                          <span className="text-muted-foreground block text-xs">Founder:</span>
                          <span className="font-semibold">{selectedMsme.founderName}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-xs">Udyam Registration:</span>
                          <span className="font-mono font-semibold">{selectedMsme.udyamNumber}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-xs">Email / Phone:</span>
                          <span className="font-semibold">
                            {selectedMsme.email} / {selectedMsme.phone}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-xs">Sector / Stage:</span>
                          <span className="font-semibold">
                            {selectedMsme.sector} ({selectedMsme.businessStage})
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-xs">Business Type:</span>
                          <span className="font-semibold">{selectedMsme.businessType}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-xs">Registration Date:</span>
                          <span className="font-semibold">
                            {new Date(selectedMsme.registrationDate).toLocaleDateString()}
                          </span>
                        </div>
                      </div>

                      {/* Description */}
                      <div className="space-y-1">
                        <span className="text-xs font-bold text-muted-foreground uppercase">Business Description</span>
                        <p className="text-sm leading-relaxed text-foreground">{selectedMsme.description}</p>
                      </div>

                      {/* Onboarding Review Controls */}
                      <div className="border-t border-b border-border/60 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="space-y-0.5">
                          <h4 className="text-sm font-bold">Review MSME Onboarding</h4>
                          <p className="text-xs text-muted-foreground">
                            Verify and update this partner's membership status.
                          </p>
                        </div>
                        <Select
                          value={selectedMsme.status}
                          onValueChange={async (v) => {
                            try {
                              const updateRes = await msmeAPI.update(selectedMsme._id, { status: v });
                              if (updateRes && updateRes.msme) {
                                setSelectedMsme(updateRes.msme);
                                toast({ title: "Status Updated", description: `MSME status updated to ${v}.` });
                                await fetchMsmes();
                              }
                            } catch (e) {
                              toast({ title: "Update Failed", variant: "destructive" });
                            }
                          }}
                        >
                          <SelectTrigger className="w-44">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Under Review">Under Review</SelectItem>
                            <SelectItem value="Active">Active</SelectItem>
                            <SelectItem value="On Hold">On Hold</SelectItem>
                            <SelectItem value="Completed">Completed</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Support Requests List */}
                      <div className="space-y-3">
                        <h4 className="text-sm font-bold flex items-center gap-1.5">
                          <Wrench size={16} className="text-primary" /> Support Requests & Actions
                        </h4>

                        {msmeRequests.length === 0 ? (
                          <p className="text-xs text-muted-foreground italic">No support requests created.</p>
                        ) : (
                          <div className="space-y-3">
                            {msmeRequests.map((req) => (
                              <div key={req._id} className="border rounded-xl p-4 space-y-3 bg-card">
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <h5 className="font-bold text-sm text-foreground">{req.category}</h5>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                      Timeline: {req.expectedTimeline} | Priority:{" "}
                                      <span className="capitalize">{req.priority}</span>
                                    </p>
                                  </div>
                                  <Badge className="text-xs font-semibold">{req.status}</Badge>
                                </div>
                                <p className="text-xs leading-relaxed text-foreground/80">{req.description}</p>

                                {req.assignedTo && (
                                  <p className="text-xs text-primary font-medium">Assigned To: {req.assignedTo}</p>
                                )}
                                {req.adminNotes && (
                                  <p className="text-xs text-muted-foreground bg-yellow-500/5 border border-yellow-500/10 p-2 rounded">
                                    Note: {req.adminNotes}
                                  </p>
                                )}

                                <div className="flex justify-end pt-1">
                                  <Button
                                    size="sm"
                                    onClick={() => {
                                      setSelectedRequest(req);
                                      setRequestUpdateForm({
                                        status: req.status,
                                        assignedTo: req.assignedTo || "",
                                        adminNotes: req.adminNotes || "",
                                        timelineNote: "",
                                      });
                                      setRequestUpdateDialogOpen(true);
                                    }}
                                    className="text-xs rounded-xl"
                                  >
                                    Manage Request
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </DialogContent>
            </Dialog>

            {/* Support Request Update Dialog */}
            <Dialog open={requestUpdateDialogOpen} onOpenChange={setRequestUpdateDialogOpen}>
              <DialogContent className="sm:max-w-md">
                {selectedRequest && (
                  <>
                    <DialogHeader>
                      <DialogTitle>Update Support: {selectedRequest.category}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-2 text-sm">
                      <div>
                        <Label>Progress Status *</Label>
                        <Select
                          value={requestUpdateForm.status}
                          onValueChange={(v) => setRequestUpdateForm((prev) => ({ ...prev, status: v }))}
                        >
                          <SelectTrigger className="mt-1">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Requested">Requested</SelectItem>
                            <SelectItem value="Under Review">Under Review</SelectItem>
                            <SelectItem value="Assigned">Assigned</SelectItem>
                            <SelectItem value="In Progress">In Progress</SelectItem>
                            <SelectItem value="Completed">Completed</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div>
                        <Label htmlFor="assignField">Assign Mentor / Cell Name</Label>
                        <Input
                          id="assignField"
                          placeholder="e.g. Dr. XYZ, Incubation Cell"
                          value={requestUpdateForm.assignedTo}
                          onChange={(e) => setRequestUpdateForm((prev) => ({ ...prev, assignedTo: e.target.value }))}
                          className="mt-1"
                        />
                      </div>

                      <div>
                        <Label htmlFor="notesField">Admin Internal Notes</Label>
                        <Textarea
                          id="notesField"
                          placeholder="Internal comments about this request..."
                          value={requestUpdateForm.adminNotes}
                          onChange={(e) => setRequestUpdateForm((prev) => ({ ...prev, adminNotes: e.target.value }))}
                          className="mt-1"
                          rows={2}
                        />
                      </div>

                      <div>
                        <Label htmlFor="timelineField">Timeline Progress Log Update Note</Label>
                        <Input
                          id="timelineField"
                          placeholder="Write progress detail (e.g. Mentor assigned / Prototype completed)"
                          value={requestUpdateForm.timelineNote}
                          onChange={(e) => setRequestUpdateForm((prev) => ({ ...prev, timelineNote: e.target.value }))}
                          className="mt-1"
                        />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setRequestUpdateDialogOpen(false)}>
                        Cancel
                      </Button>
                      <Button
                        onClick={async () => {
                          try {
                            const res = await msmeAPI.updateSupportRequest(selectedRequest._id, requestUpdateForm);
                            if (res && res.request) {
                              toast({
                                title: "Support Updated",
                                description: "Request updated and notification dispatched.",
                              });

                              // Reload current MSME's support requests list
                              const reqsRes = await msmeAPI.getSupportRequests(selectedMsme._id);
                              if (reqsRes && reqsRes.requests) {
                                setMsmeRequests(reqsRes.requests);
                              }

                              setRequestUpdateDialogOpen(false);
                            }
                          } catch (e) {
                            toast({ title: "Failed to update support request", variant: "destructive" });
                          }
                        }}
                      >
                        Save Changes
                      </Button>
                    </DialogFooter>
                  </>
                )}
              </DialogContent>
            </Dialog>
          </>
        )}

        {/* Resources Tab */}
        {activeTab === "resources" && (
          <>
            {/* Resource statistics banner */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <Card className="p-4 border-border shadow-sm flex flex-col justify-between">
                <span className="text-xs text-muted-foreground uppercase font-bold text-slate-500">
                  Total Resources
                </span>
                <span className="text-3xl font-extrabold text-foreground">{resources.length}</span>
              </Card>
              <Card className="p-4 border-border shadow-sm flex flex-col justify-between">
                <span className="text-xs text-muted-foreground uppercase font-bold text-slate-500">Published</span>
                <span className="text-3xl font-extrabold text-green-600">
                  {resources.filter((r) => r.status === "Published").length}
                </span>
              </Card>
              <Card className="p-4 border-border shadow-sm flex flex-col justify-between">
                <span className="text-xs text-muted-foreground uppercase font-bold text-slate-500">Drafts</span>
                <span className="text-3xl font-extrabold text-yellow-600">
                  {resources.filter((r) => r.status === "Draft").length}
                </span>
              </Card>
              <Card className="p-4 border-border shadow-sm flex flex-col justify-between">
                <span className="text-xs text-muted-foreground uppercase font-bold text-slate-500">Featured</span>
                <span className="text-3xl font-extrabold text-purple-600">
                  {resources.filter((r) => r.featured).length}
                </span>
              </Card>
            </div>

            {/* Resources list, search & filters */}
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between mb-4">
              <div className="flex gap-2 w-full sm:max-w-md">
                <Input
                  placeholder="Search resources by title, description or tags..."
                  value={resourceSearch}
                  onChange={(e) => setResourceSearch(e.target.value)}
                  className="w-full"
                />
              </div>
              <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                <Select value={resourceCategoryFilter} onValueChange={setResourceCategoryFilter}>
                  <SelectTrigger className="w-full sm:w-36">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    <SelectItem value="Government Schemes & Grants">Schemes & Grants</SelectItem>
                    <SelectItem value="Guides & Documents">Guides & Docs</SelectItem>
                    <SelectItem value="Makerspace Resources">Makerspace</SelectItem>
                    <SelectItem value="Templates">Templates</SelectItem>
                    <SelectItem value="Learning Resources">Learning</SelectItem>
                    <SelectItem value="Important Links">Links</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={resourceTypeFilter} onValueChange={setResourceTypeFilter}>
                  <SelectTrigger className="w-full sm:w-28">
                    <SelectValue placeholder="Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="PDF">PDF</SelectItem>
                    <SelectItem value="Document">Document</SelectItem>
                    <SelectItem value="Video">Video</SelectItem>
                    <SelectItem value="External Link">External Link</SelectItem>
                    <SelectItem value="Guide">Guide</SelectItem>
                    <SelectItem value="Template">Template</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={resourceStatusFilter} onValueChange={setResourceStatusFilter}>
                  <SelectTrigger className="w-full sm:w-28">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="Published">Published</SelectItem>
                    <SelectItem value="Draft">Draft</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  onClick={() => {
                    setSelectedResource(null);
                    setResourceForm({
                      title: "",
                      shortDescription: "",
                      description: "",
                      category: "Government Schemes & Grants",
                      type: "PDF",
                      tags: "",
                      fileUrl: "",
                      externalUrl: "",
                      videoUrl: "",
                      thumbnail: "",
                      author: "",
                      organization: "",
                      status: "Draft",
                      featured: false,
                    });
                    setResourceDialogOpen(true);
                  }}
                  className="gap-1.5"
                >
                  <Plus size={16} /> Add Resource
                </Button>
              </div>
            </div>

            {/* Resources Table */}
            {resources.length === 0 ? (
              <div className="text-center py-20 text-muted-foreground bg-card rounded-2xl border">
                <ClipboardList size={48} className="mx-auto mb-4 opacity-30" />
                <p className="font-bold">No resources created yet.</p>
              </div>
            ) : (
              <div className="bg-card rounded-xl border border-border shadow overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Resource Title</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Featured</TableHead>
                      <TableHead>Views/Dl</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {resources
                      .filter((r) => {
                        const matchesSearch =
                          r.title.toLowerCase().includes(resourceSearch.toLowerCase()) ||
                          r.shortDescription.toLowerCase().includes(resourceSearch.toLowerCase()) ||
                          (r.tags &&
                            r.tags.some((t: string) => t.toLowerCase().includes(resourceSearch.toLowerCase())));
                        const matchesCategory =
                          resourceCategoryFilter === "all" || r.category === resourceCategoryFilter;
                        const matchesType = resourceTypeFilter === "all" || r.type === resourceTypeFilter;
                        const matchesStatus = resourceStatusFilter === "all" || r.status === resourceStatusFilter;
                        return matchesSearch && matchesCategory && matchesType && matchesStatus;
                      })
                      .map((r) => (
                        <TableRow key={r._id}>
                          <TableCell className="font-bold max-w-[220px] truncate">{r.title}</TableCell>
                          <TableCell className="text-xs max-w-[150px] truncate">{r.category}</TableCell>
                          <TableCell className="text-xs">{r.type}</TableCell>
                          <TableCell>
                            <button
                              onClick={async () => {
                                try {
                                  await resourcesAPI.toggleStatus(r._id);
                                  await fetchAdminResources();
                                  toast({ title: "Status Updated" });
                                } catch (e) {
                                  toast({ title: "Toggle status failed", variant: "destructive" });
                                }
                              }}
                            >
                              <Badge
                                className={
                                  r.status === "Published"
                                    ? "bg-green-500/15 text-green-700 border-green-300"
                                    : "bg-yellow-500/15 text-yellow-700 border-yellow-300"
                                }
                              >
                                {r.status}
                              </Badge>
                            </button>
                          </TableCell>
                          <TableCell>
                            <button
                              onClick={async () => {
                                try {
                                  await resourcesAPI.toggleFeatured(r._id);
                                  await fetchAdminResources();
                                  toast({ title: "Featured state toggled" });
                                } catch (e) {
                                  toast({ title: "Toggle featured failed", variant: "destructive" });
                                }
                              }}
                            >
                              <Badge
                                className={
                                  r.featured
                                    ? "bg-purple-500/15 text-purple-700 border-purple-300"
                                    : "bg-slate-500/15 text-slate-700 border-slate-300"
                                }
                              >
                                {r.featured ? "Yes" : "No"}
                              </Badge>
                            </button>
                          </TableCell>
                          <TableCell className="text-xs font-mono">
                            👁 {r.views} / 📥 {r.downloads}
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setSelectedResource(r);
                                  setResourceForm({
                                    title: r.title,
                                    shortDescription: r.shortDescription,
                                    description: r.description || "",
                                    category: r.category,
                                    type: r.type,
                                    tags: r.tags ? r.tags.join(", ") : "",
                                    fileUrl: r.fileUrl || "",
                                    externalUrl: r.externalUrl || "",
                                    videoUrl: r.videoUrl || "",
                                    thumbnail: r.thumbnail || "",
                                    author: r.author || "",
                                    organization: r.organization || "",
                                    status: r.status,
                                    featured: r.featured,
                                  });
                                  setResourceDialogOpen(true);
                                }}
                                className="p-1.5 rounded-md"
                              >
                                <Pencil size={14} />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={async () => {
                                  if (confirm("Are you sure you want to delete this resource?")) {
                                    try {
                                      await resourcesAPI.delete(r._id);
                                      await fetchAdminResources();
                                      toast({ title: "Resource Deleted" });
                                    } catch (e) {
                                      toast({ title: "Delete resource failed", variant: "destructive" });
                                    }
                                  }
                                }}
                                className="p-1.5 text-destructive hover:text-destructive hover:bg-destructive/10 rounded-md"
                              >
                                <X size={14} />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {/* Add / Edit Resource Dialog Form */}
            <Dialog open={resourceDialogOpen} onOpenChange={setResourceDialogOpen}>
              <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>
                    {selectedResource ? "Edit Resource Library Item" : "Add Resource Library Item"}
                  </DialogTitle>
                </DialogHeader>

                <div className="space-y-4 py-2 text-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="resTitle">Title *</Label>
                      <Input
                        id="resTitle"
                        value={resourceForm.title}
                        onChange={(e) => setResourceForm((prev) => ({ ...prev, title: e.target.value }))}
                        placeholder="e.g. MSME Registration Guide"
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="resCategory">Category *</Label>
                      <Select
                        value={resourceForm.category}
                        onValueChange={(v) => setResourceForm((prev) => ({ ...prev, category: v }))}
                      >
                        <SelectTrigger className="mt-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Government Schemes & Grants">Government Schemes & Grants</SelectItem>
                          <SelectItem value="Guides & Documents">Guides & Documents</SelectItem>
                          <SelectItem value="Makerspace Resources">Makerspace Resources</SelectItem>
                          <SelectItem value="Templates">Templates</SelectItem>
                          <SelectItem value="Learning Resources">Learning Resources</SelectItem>
                          <SelectItem value="Important Links">Important Links</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="resType">Resource Type *</Label>
                      <Select
                        value={resourceForm.type}
                        onValueChange={(v) => setResourceForm((prev) => ({ ...prev, type: v }))}
                      >
                        <SelectTrigger className="mt-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="PDF">PDF</SelectItem>
                          <SelectItem value="Document">Document</SelectItem>
                          <SelectItem value="Video">Video</SelectItem>
                          <SelectItem value="External Link">External Link</SelectItem>
                          <SelectItem value="Guide">Guide / Article</SelectItem>
                          <SelectItem value="Template">Template</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="resTags">Tags (Comma-separated)</Label>
                      <Input
                        id="resTags"
                        value={resourceForm.tags}
                        onChange={(e) => setResourceForm((prev) => ({ ...prev, tags: e.target.value }))}
                        placeholder="e.g. MSME, Funding, PitchDeck"
                        className="mt-1"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="resAuthor">Author / Owner</Label>
                      <Input
                        id="resAuthor"
                        value={resourceForm.author}
                        onChange={(e) => setResourceForm((prev) => ({ ...prev, author: e.target.value }))}
                        placeholder="e.g. Placement Cell, Incubation Team"
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="resOrg">Organization</Label>
                      <Input
                        id="resOrg"
                        value={resourceForm.organization}
                        onChange={(e) => setResourceForm((prev) => ({ ...prev, organization: e.target.value }))}
                        placeholder="e.g. CMRIT, StartupIndia"
                        className="mt-1"
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="resShortDesc">Short Summary Description *</Label>
                    <Input
                      id="resShortDesc"
                      value={resourceForm.shortDescription}
                      onChange={(e) => setResourceForm((prev) => ({ ...prev, shortDescription: e.target.value }))}
                      placeholder="Brief one-line summary for cards listing..."
                      className="mt-1"
                    />
                  </div>

                  {/* PDF or Document File Upload Widget */}
                  {(resourceForm.type === "PDF" ||
                    resourceForm.type === "Document" ||
                    resourceForm.type === "Template") && (
                    <div className="border border-border/80 p-4 rounded-xl space-y-2">
                      <Label className="font-semibold block">Resource Document File *</Label>
                      <div className="flex gap-2 items-center">
                        <Input
                          type="file"
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,image/*"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setIsUploadingResourceFile(true);
                            try {
                              const res = await uploadsAPI.uploadResourceFile(file);
                              if (res && res.url) {
                                setResourceForm((prev) => ({ ...prev, fileUrl: res.url }));
                                toast({ title: "File Uploaded Successfully" });
                              }
                            } catch (err: any) {
                              toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
                            } finally {
                              setIsUploadingResourceFile(false);
                            }
                          }}
                        />
                      </div>
                      {isUploadingResourceFile && (
                        <p className="text-xs text-muted-foreground animate-pulse">Uploading file to Cloudinary...</p>
                      )}
                      {resourceForm.fileUrl && (
                        <p className="text-xs font-mono text-green-600 truncate">Uploaded: {resourceForm.fileUrl}</p>
                      )}
                    </div>
                  )}

                  {/* External URL Widget */}
                  {resourceForm.type === "External Link" && (
                    <div>
                      <Label htmlFor="resExt">Portal External Link URL *</Label>
                      <Input
                        id="resExt"
                        value={resourceForm.externalUrl}
                        onChange={(e) => setResourceForm((prev) => ({ ...prev, externalUrl: e.target.value }))}
                        placeholder="https://udyamregistration.gov.in"
                        className="mt-1"
                      />
                    </div>
                  )}

                  {/* Video URL Widget */}
                  {resourceForm.type === "Video" && (
                    <div>
                      <Label htmlFor="resVid">Video Streaming Link URL *</Label>
                      <Input
                        id="resVid"
                        value={resourceForm.videoUrl}
                        onChange={(e) => setResourceForm((prev) => ({ ...prev, videoUrl: e.target.value }))}
                        placeholder="https://www.youtube.com/watch?v=..."
                        className="mt-1"
                      />
                    </div>
                  )}

                  {/* Rich Text Description Widget */}
                  <div>
                    <Label htmlFor="resFullDesc">Full Content (For Articles/Guides)</Label>
                    <Textarea
                      id="resFullDesc"
                      value={resourceForm.description}
                      onChange={(e) => setResourceForm((prev) => ({ ...prev, description: e.target.value }))}
                      placeholder="Type the full text, manual guide, or instructions here..."
                      rows={5}
                      className="mt-1"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4 border-t pt-4">
                    <div>
                      <Label>Publishing Status</Label>
                      <Select
                        value={resourceForm.status}
                        onValueChange={(v) => setResourceForm((prev) => ({ ...prev, status: v }))}
                      >
                        <SelectTrigger className="mt-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Draft">Draft</SelectItem>
                          <SelectItem value="Published">Published</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex items-center gap-2 pt-6">
                      <input
                        type="checkbox"
                        id="resFeatured"
                        checked={resourceForm.featured}
                        onChange={(e) => setResourceForm((prev) => ({ ...prev, featured: e.target.checked }))}
                        className="w-4 h-4 rounded border-border"
                      />
                      <label htmlFor="resFeatured" className="font-semibold cursor-pointer select-none">
                        Mark as Featured Resource
                      </label>
                    </div>
                  </div>
                </div>

                <DialogFooter className="border-t pt-4">
                  <Button variant="outline" onClick={() => setResourceDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    disabled={isUploadingResourceFile}
                    onClick={async () => {
                      if (!resourceForm.title.trim() || !resourceForm.shortDescription.trim()) {
                        toast({
                          title: "Incomplete Details",
                          description: "Title and Short description are required.",
                          variant: "destructive",
                        });
                        return;
                      }

                      // Parse tags
                      const tagsArray = resourceForm.tags
                        ? resourceForm.tags
                            .split(",")
                            .map((t) => t.trim())
                            .filter(Boolean)
                        : [];

                      const payload = {
                        ...resourceForm,
                        tags: tagsArray,
                      };

                      try {
                        if (selectedResource) {
                          await resourcesAPI.update(selectedResource._id, payload);
                          toast({ title: "Resource Updated" });
                        } else {
                          await resourcesAPI.create(payload);
                          toast({ title: "Resource Added Successfully" });
                        }
                        await fetchAdminResources();
                        setResourceDialogOpen(false);
                      } catch (err: any) {
                        toast({ title: "Save Failed", description: err.message, variant: "destructive" });
                      }
                    }}
                  >
                    {selectedResource ? "Save Changes" : "Create Item"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}

        {/* Startups/Incubation Tab */}
        {activeTab === "startups" && (
          <>
            {/* Startup Statistics Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <Card className="p-4 border-border shadow-sm flex flex-col justify-between">
                <span className="text-xs text-muted-foreground uppercase font-bold text-slate-500">
                  Total Applications
                </span>
                <span className="text-3xl font-extrabold text-foreground">{startupApps.length}</span>
              </Card>
              <Card className="p-4 border-border shadow-sm flex flex-col justify-between">
                <span className="text-xs text-muted-foreground uppercase font-bold text-slate-500">Submitted</span>
                <span className="text-3xl font-extrabold text-yellow-600">
                  {startupApps.filter((s) => s.status === "Submitted").length}
                </span>
              </Card>
              <Card className="p-4 border-border shadow-sm flex flex-col justify-between">
                <span className="text-xs text-muted-foreground uppercase font-bold text-slate-500">Under Review</span>
                <span className="text-3xl font-extrabold text-blue-600">
                  {
                    startupApps.filter(
                      (s) =>
                        s.status === "Under Review" ||
                        s.status === "Shortlisted" ||
                        s.status === "Interview / Discussion",
                    ).length
                  }
                </span>
              </Card>
              <Card className="p-4 border-border shadow-sm flex flex-col justify-between">
                <span className="text-xs text-muted-foreground uppercase font-bold text-slate-500">
                  Approved/Incubated
                </span>
                <span className="text-3xl font-extrabold text-green-600">
                  {startupApps.filter((s) => s.status === "Approved" || s.status === "Incubated").length}
                </span>
              </Card>
            </div>

            {/* List view search and filters */}
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between mb-4">
              <div className="flex gap-2 w-full sm:max-w-md">
                <Input
                  placeholder="Search applications by ID, name, founder or email..."
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  className="w-full"
                />
              </div>
              <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                <Select value={appTypeFilter} onValueChange={setAppTypeFilter}>
                  <SelectTrigger className="w-full sm:w-36">
                    <SelectValue placeholder="Applicant Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Applicants</SelectItem>
                    <SelectItem value="student">Student</SelectItem>
                    <SelectItem value="faculty">Faculty</SelectItem>
                    <SelectItem value="external">External Entrepreneur</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={appStageFilter} onValueChange={setAppStageFilter}>
                  <SelectTrigger className="w-full sm:w-28">
                    <SelectValue placeholder="Venture Stage" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Stages</SelectItem>
                    <SelectItem value="startup">Startup</SelectItem>
                    <SelectItem value="idea">Idea</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={appStatusFilter} onValueChange={setAppStatusFilter}>
                  <SelectTrigger className="w-full sm:w-32">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="Submitted">Submitted</SelectItem>
                    <SelectItem value="Under Review">Under Review</SelectItem>
                    <SelectItem value="Shortlisted">Shortlisted</SelectItem>
                    <SelectItem value="Interview / Discussion">Interview</SelectItem>
                    <SelectItem value="Approved">Approved</SelectItem>
                    <SelectItem value="Incubated">Incubated</SelectItem>
                    <SelectItem value="Rejected">Rejected</SelectItem>
                    <SelectItem value="On Hold">On Hold</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Startups Table */}
            {startupApps.length === 0 ? (
              <div className="text-center py-20 text-muted-foreground bg-card rounded-2xl border">
                <Lightbulb size={48} className="mx-auto mb-4 opacity-30" />
                <p className="font-bold">No incubation applications received yet.</p>
              </div>
            ) : (
              <div className="bg-card rounded-xl border border-border shadow overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Application ID</TableHead>
                      <TableHead>Founder / Applicant</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Venture Stage</TableHead>
                      <TableHead>Startup Name</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Published</TableHead>
                      <TableHead>Submitted Date</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {startupApps
                      .filter((s) => {
                        const founderName = s.formData.founderInformation?.name || s.formData.personalInfo?.name || "";
                        const founderEmail =
                          s.formData.founderInformation?.email || s.formData.personalInfo?.email || "";
                        const startupName = s.publicProfile?.startupName || "";
                        const matchesSearch =
                          s.applicationId.toLowerCase().includes(appSearch.toLowerCase()) ||
                          founderName.toLowerCase().includes(appSearch.toLowerCase()) ||
                          founderEmail.toLowerCase().includes(appSearch.toLowerCase()) ||
                          startupName.toLowerCase().includes(appSearch.toLowerCase());
                        const matchesType = appTypeFilter === "all" || s.applicantType === appTypeFilter;
                        const matchesStage = appStageFilter === "all" || s.ventureStage === appStageFilter;
                        const matchesStatus = appStatusFilter === "all" || s.status === appStatusFilter;
                        return matchesSearch && matchesType && matchesStage && matchesStatus;
                      })
                      .map((s) => {
                        const founderName =
                          s.formData.founderInformation?.name || s.formData.personalInfo?.name || "N/A";
                        const startupName = s.publicProfile?.startupName || "Idea Stage";
                        return (
                          <TableRow key={s._id}>
                            <TableCell className="font-mono text-xs font-bold">{s.applicationId}</TableCell>
                            <TableCell className="font-semibold">{founderName}</TableCell>
                            <TableCell className="capitalize text-xs">{s.applicantType}</TableCell>
                            <TableCell className="capitalize text-xs font-semibold">{s.ventureStage}</TableCell>
                            <TableCell className="max-w-[150px] truncate">{startupName}</TableCell>
                            <TableCell>
                              <Badge
                                className={
                                  s.status === "Incubated" || s.status === "Approved"
                                    ? "bg-green-500/15 text-green-700 border-green-300"
                                    : s.status === "Rejected"
                                      ? "bg-red-500/15 text-red-700 border-red-300"
                                      : "bg-yellow-500/15 text-yellow-700 border-yellow-300"
                                }
                              >
                                {s.status}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={s.published ? "default" : "outline"}
                                className="text-[10px] uppercase font-bold"
                              >
                                {s.published ? `Yes (${s.publishedCategory})` : "No"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs">{new Date(s.createdAt).toLocaleDateString()}</TableCell>
                            <TableCell>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  // Fetch complete application detail
                                  try {
                                    const res = await startupsAPI.getAdminDetails(s._id);
                                    if (res && res.application) {
                                      setSelectedApp(res.application);
                                      setNotesForm({
                                        adminNotes: res.application.adminNotes || "",
                                        assignedTo: res.application.assignedTo || "",
                                      });
                                      setPublishForm({
                                        published: res.application.published || false,
                                        publishedCategory: res.application.publishedCategory || "Student",
                                        publicProfile: {
                                          logo: res.application.publicProfile?.logo || "",
                                          startupName:
                                            res.application.publicProfile?.startupName ||
                                            res.application.formData.startupBasics?.name ||
                                            res.application.formData.ideaBasics?.title ||
                                            "",
                                          founder:
                                            res.application.publicProfile?.founder ||
                                            res.application.formData.founderInformation?.name ||
                                            res.application.formData.personalInfo?.name ||
                                            "",
                                          sector:
                                            res.application.publicProfile?.sector ||
                                            res.application.formData.startupBasics?.tagline ||
                                            "",
                                          shortDescription:
                                            res.application.publicProfile?.shortDescription ||
                                            res.application.formData.startupBasics?.elevatorPitch ||
                                            res.application.formData.ideaBasics?.elevatorPitch ||
                                            "",
                                          problem:
                                            res.application.publicProfile?.problem ||
                                            res.application.formData.startupBasics?.problemStatement ||
                                            res.application.formData.ideaBasics?.problemStatement ||
                                            "",
                                          solution:
                                            res.application.publicProfile?.solution ||
                                            res.application.formData.solutionDetails?.solutionExplanation ||
                                            res.application.formData.solutionDetails?.ideaDetails ||
                                            "",
                                          website:
                                            res.application.publicProfile?.website ||
                                            res.application.formData.productStage?.demoLink ||
                                            "",
                                          socialLinks: res.application.publicProfile?.socialLinks || [],
                                          currentStage:
                                            res.application.publicProfile?.currentStage ||
                                            res.application.formData.productStage?.currentStage ||
                                            (res.application.ventureStage === "idea" ? "Idea" : "Prototype"),
                                          incubationInfo: res.application.publicProfile?.incubationInfo || "",
                                        },
                                      });
                                      setAppDetailsOpen(true);
                                    }
                                  } catch (err) {
                                    toast({ title: "Failed to fetch details", variant: "destructive" });
                                  }
                                }}
                              >
                                View Details
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </div>
            )}

            {/* Application Detail View Modal */}
            <Dialog open={appDetailsOpen} onOpenChange={setAppDetailsOpen}>
              {selectedApp && (
                <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
                  <DialogHeader className="border-b pb-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <DialogTitle className="font-extrabold text-xl">{selectedApp.applicationId}</DialogTitle>
                        <p className="text-xs text-muted-foreground font-semibold mt-1">
                          Venture Stage:{" "}
                          <span className="capitalize text-foreground font-bold">{selectedApp.ventureStage}</span> |
                          Applicant:{" "}
                          <span className="capitalize text-foreground font-bold">{selectedApp.applicantType}</span>
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => {
                            setStatusForm({ status: selectedApp.status, note: "" });
                            setStatusDialogOpen(true);
                          }}
                          className="bg-primary hover:bg-primary/90 font-bold"
                        >
                          Change Status
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPublishingDialogOpen(true)}
                          className="font-bold border-primary text-primary hover:bg-primary/5"
                        >
                          Publish Settings
                        </Button>
                      </div>
                    </div>
                  </DialogHeader>

                  <div className="space-y-6 py-4 text-sm">
                    {/* Publication helper alert */}
                    {(selectedApp.status === "Approved" || selectedApp.status === "Incubated") &&
                      !selectedApp.published && (
                        <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl p-4 flex gap-2.5 items-start text-xs font-semibold">
                          <AlertCircle className="w-4 h-4 shrink-0 text-yellow-600 mt-0.5" />
                          <div>
                            <p className="font-bold">Publish to Public Directory</p>
                            <p className="text-muted-foreground font-normal mt-0.5">
                              This application has been marked as <strong>{selectedApp.status}</strong>, but it is not
                              published to the student/faculty startups directory yet. Click the{" "}
                              <strong>Publish Settings</strong> button in the top right to publish it.
                            </p>
                          </div>
                        </div>
                      )}

                    {/* Admin internal notes widget */}
                    <div className="grid md:grid-cols-2 gap-4 border border-border bg-slate-50 p-4 rounded-xl">
                      <div>
                        <Label htmlFor="appAssignee" className="font-semibold text-xs text-muted-foreground uppercase">
                          Assigned Incubator Admin
                        </Label>
                        <Input
                          id="appAssignee"
                          value={notesForm.assignedTo}
                          onChange={(e) => setNotesForm((prev) => ({ ...prev, assignedTo: e.target.value }))}
                          placeholder="Admin Name / Team"
                          className="mt-1 bg-white h-8 text-xs font-semibold"
                        />
                      </div>
                      <div>
                        <Label htmlFor="appNotes" className="font-semibold text-xs text-muted-foreground uppercase">
                          Internal Admin notes (Private)
                        </Label>
                        <Textarea
                          id="appNotes"
                          value={notesForm.adminNotes}
                          onChange={(e) => setNotesForm((prev) => ({ ...prev, adminNotes: e.target.value }))}
                          placeholder="Type private admin evaluation reviews..."
                          rows={2}
                          className="mt-1 bg-white text-xs"
                        />
                      </div>
                      <div className="md:col-span-2 flex justify-end">
                        <Button
                          size="sm"
                          onClick={async () => {
                            try {
                              await startupsAPI.updateAdminNotes(selectedApp._id, notesForm);
                              toast({ title: "Internal Notes Saved" });
                            } catch (e) {
                              toast({ title: "Failed to update notes", variant: "destructive" });
                            }
                          }}
                          className="h-8 text-xs font-semibold px-4"
                        >
                          Save Internal Notes
                        </Button>
                      </div>
                    </div>

                    {/* Question Answers Details Section */}
                    <div className="space-y-4">
                      <h4 className="font-extrabold text-foreground border-b pb-1 uppercase text-xs tracking-wider text-primary">
                        Submitted Form Information
                      </h4>

                      {selectedApp.ventureStage === "startup" ? (
                        /* Render Startup Detailed sections */
                        <div className="space-y-5">
                          {/* Founder Info */}
                          <div className="space-y-2">
                            <h5 className="font-bold text-slate-800 text-sm">1. Founder Information</h5>
                            <div className="grid grid-cols-2 gap-y-2 gap-x-4 pl-3 border-l-2 border-slate-200">
                              <p>
                                <span className="text-muted-foreground font-semibold">Name:</span>{" "}
                                {selectedApp.formData.founderInformation?.name}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Email:</span>{" "}
                                {selectedApp.formData.founderInformation?.email}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Phone:</span>{" "}
                                {selectedApp.formData.founderInformation?.phone}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">College/Dept/Year:</span>{" "}
                                {selectedApp.formData.founderInformation?.collegeDeptYear || "N/A"}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">LinkedIn:</span>{" "}
                                <a
                                  href={selectedApp.formData.founderInformation?.linkedin}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:underline"
                                >
                                  {selectedApp.formData.founderInformation?.linkedin || "N/A"}
                                </a>
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">GitHub:</span>{" "}
                                <a
                                  href={selectedApp.formData.founderInformation?.github}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:underline"
                                >
                                  {selectedApp.formData.founderInformation?.github || "N/A"}
                                </a>
                              </p>
                              <p className="col-span-2">
                                <span className="text-muted-foreground font-semibold">Previous Startup:</span>{" "}
                                {selectedApp.formData.founderInformation?.prevExperience}{" "}
                                {selectedApp.formData.founderInformation?.prevExperienceDetails
                                  ? `(${selectedApp.formData.founderInformation.prevExperienceDetails})`
                                  : ""}
                              </p>
                              <p className="col-span-2">
                                <span className="text-muted-foreground font-semibold">Work Experience:</span>{" "}
                                {selectedApp.formData.founderInformation?.workExperience || "N/A"}
                              </p>
                            </div>
                          </div>

                          {/* Team details */}
                          <div className="space-y-2">
                            <h5 className="font-bold text-slate-800 text-sm">2. Team Details</h5>
                            <div className="grid grid-cols-2 gap-y-2 gap-x-4 pl-3 border-l-2 border-slate-200">
                              <p>
                                <span className="text-muted-foreground font-semibold">Team Size:</span>{" "}
                                {selectedApp.formData.teamDetails?.size}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Duration Together:</span>{" "}
                                {selectedApp.formData.teamDetails?.duration || "N/A"}
                              </p>
                              <p className="col-span-2">
                                <span className="text-muted-foreground font-semibold">Cofounder Names/Roles:</span>{" "}
                                {selectedApp.formData.teamDetails?.cofounders || "N/A"}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Equity split:</span>{" "}
                                {selectedApp.formData.teamDetails?.equitySplit || "N/A"}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Team Conflicts:</span>{" "}
                                {selectedApp.formData.teamDetails?.conflicts || "N/A"}
                              </p>
                            </div>
                          </div>

                          {/* Startup Basics */}
                          <div className="space-y-2">
                            <h5 className="font-bold text-slate-800 text-sm">3. Startup Basics</h5>
                            <div className="pl-3 border-l-2 border-slate-200 space-y-2">
                              <p>
                                <span className="text-muted-foreground font-semibold">Startup Name:</span>{" "}
                                <span className="font-bold text-slate-900">
                                  {selectedApp.formData.startupBasics?.name}
                                </span>
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Tagline:</span>{" "}
                                {selectedApp.formData.startupBasics?.tagline || "N/A"}
                              </p>
                              <p className="whitespace-pre-wrap">
                                <span className="text-muted-foreground font-semibold">Elevator Pitch:</span>{" "}
                                {selectedApp.formData.startupBasics?.elevatorPitch || "N/A"}
                              </p>
                              <p className="whitespace-pre-wrap">
                                <span className="text-muted-foreground font-semibold">Detailed Problem:</span>{" "}
                                {selectedApp.formData.startupBasics?.problemStatement || "N/A"}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Target Demographics:</span>{" "}
                                {selectedApp.formData.startupBasics?.targetAudience || "N/A"}
                              </p>
                            </div>
                          </div>

                          {/* SolutionDetails */}
                          <div className="space-y-2">
                            <h5 className="font-bold text-slate-800 text-sm">4. Solution & Replicability</h5>
                            <div className="pl-3 border-l-2 border-slate-200 space-y-2">
                              <p className="whitespace-pre-wrap">
                                <span className="text-muted-foreground font-semibold">Proposed Solution:</span>{" "}
                                {selectedApp.formData.solutionDetails?.solutionExplanation}
                              </p>
                              <p className="whitespace-pre-wrap">
                                <span className="text-muted-foreground font-semibold">Why is it better:</span>{" "}
                                {selectedApp.formData.solutionDetails?.solutionBetter}
                              </p>
                              <p className="whitespace-pre-wrap">
                                <span className="text-muted-foreground font-semibold">Features:</span>{" "}
                                {selectedApp.formData.solutionDetails?.solutionFeatures}
                              </p>
                              <p className="whitespace-pre-wrap">
                                <span className="text-muted-foreground font-semibold">Defensibility ( USP / IP ):</span>{" "}
                                {selectedApp.formData.solutionDetails?.solutionReplicate}
                              </p>
                            </div>
                          </div>

                          {/* Traction & Markets */}
                          <div className="space-y-2">
                            <h5 className="font-bold text-slate-800 text-sm">5. Traction, Product & Target Market</h5>
                            <div className="grid grid-cols-2 gap-y-2 gap-x-4 pl-3 border-l-2 border-slate-200">
                              <p>
                                <span className="text-muted-foreground font-semibold">Product Stage:</span>{" "}
                                {selectedApp.formData.productStage?.currentStage}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Demo link:</span>{" "}
                                <a
                                  href={selectedApp.formData.productStage?.demoLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:underline"
                                >
                                  {selectedApp.formData.productStage?.demoLink || "N/A"}
                                </a>
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Total Users:</span>{" "}
                                {selectedApp.formData.tractionMetrics?.usersCount}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Active Users:</span>{" "}
                                {selectedApp.formData.tractionMetrics?.activeUsers || "N/A"}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Growth rate:</span>{" "}
                                {selectedApp.formData.tractionMetrics?.growthRate || "N/A"}%
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Revenue:</span>{" "}
                                {selectedApp.formData.tractionMetrics?.revenue || "N/A"}
                              </p>
                              <p className="col-span-2">
                                <span className="text-muted-foreground font-semibold">Target Market Audience:</span>{" "}
                                {selectedApp.formData.targetMarket?.targetAudienceText || "N/A"}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">TAM/SAM/SOM:</span>{" "}
                                {selectedApp.formData.targetMarket?.marketSize || "N/A"}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Geography focus:</span>{" "}
                                {selectedApp.formData.targetMarket?.geographyFocus || "N/A"}
                              </p>
                            </div>
                            {selectedApp.formData.productStage?.screenshots?.length > 0 && (
                              <div className="pl-3 border-l-2 border-slate-200 mt-2">
                                <span className="text-muted-foreground font-semibold block text-xs">
                                  Attached Files / Pitch Deck:
                                </span>
                                <div className="flex flex-wrap gap-2 mt-1">
                                  {selectedApp.formData.productStage.screenshots.map((url: string, idx: number) => (
                                    <Button
                                      key={idx}
                                      size="sm"
                                      variant="outline"
                                      onClick={() => window.open(url, "_blank")}
                                      className="text-xs h-7 gap-1"
                                    >
                                      View Document {idx + 1} <ExternalLink size={12} />
                                    </Button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Business Model */}
                          <div className="space-y-2">
                            <h5 className="font-bold text-slate-800 text-sm">6. Business Model & Tech</h5>
                            <div className="pl-3 border-l-2 border-slate-200 space-y-2">
                              <p>
                                <span className="text-muted-foreground font-semibold">Revenue Model:</span>{" "}
                                {selectedApp.formData.businessModel?.revenueModel}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Pricing Strategy:</span>{" "}
                                {selectedApp.formData.businessModel?.pricingStrategy}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Tech stack:</span>{" "}
                                {selectedApp.formData.techOperations?.techStack || "N/A"}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Product Builder:</span>{" "}
                                {selectedApp.formData.techOperations?.productBuilder || "N/A"}
                              </p>
                              <p className="whitespace-pre-wrap">
                                <span className="text-muted-foreground font-semibold">Scalability/Concerns:</span>{" "}
                                {selectedApp.formData.techOperations?.scalabilityConcerns || "N/A"}
                              </p>
                            </div>
                          </div>

                          {/* Support Required */}
                          <div className="space-y-2">
                            <h5 className="font-bold text-slate-800 text-sm">7. Support Required & Final Filters</h5>
                            <div className="pl-3 border-l-2 border-slate-200 space-y-2">
                              <p>
                                <span className="text-muted-foreground font-semibold">Needs Help With:</span>{" "}
                                {(selectedApp.formData.supportRequired?.supportOptions || []).join(", ") || "N/A"}
                              </p>
                              <p className="whitespace-pre-wrap">
                                <span className="text-muted-foreground font-semibold">
                                  Detailed Support explanation:
                                </span>{" "}
                                {selectedApp.formData.supportRequired?.supportHelpExplain || "N/A"}
                              </p>
                              <p className="whitespace-pre-wrap">
                                <span className="text-muted-foreground font-semibold">Why Incubation:</span>{" "}
                                {selectedApp.formData.finalFilter?.whySelect}
                              </p>
                            </div>
                          </div>
                        </div>
                      ) : (
                        /* Render Idea Detailed sections */
                        <div className="space-y-5">
                          {/* Personal Info */}
                          <div className="space-y-2">
                            <h5 className="font-bold text-slate-800 text-sm">1. Personal Info</h5>
                            <div className="grid grid-cols-2 gap-y-2 gap-x-4 pl-3 border-l-2 border-slate-200">
                              <p>
                                <span className="text-muted-foreground font-semibold">Name:</span>{" "}
                                {selectedApp.formData.personalInfo?.name}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Email:</span>{" "}
                                {selectedApp.formData.personalInfo?.email}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Phone:</span>{" "}
                                {selectedApp.formData.personalInfo?.phone}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">College/Dept/Year:</span>{" "}
                                {selectedApp.formData.personalInfo?.collegeDeptYear || "N/A"}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">LinkedIn:</span>{" "}
                                <a
                                  href={selectedApp.formData.personalInfo?.linkedin}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:underline"
                                >
                                  {selectedApp.formData.personalInfo?.linkedin || "N/A"}
                                </a>
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">GitHub:</span>{" "}
                                <a
                                  href={selectedApp.formData.personalInfo?.github}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:underline"
                                >
                                  {selectedApp.formData.personalInfo?.github || "N/A"}
                                </a>
                              </p>
                            </div>
                          </div>

                          {/* Idea Basics */}
                          <div className="space-y-2">
                            <h5 className="font-bold text-slate-800 text-sm">2. Idea Basics & Solution</h5>
                            <div className="pl-3 border-l-2 border-slate-200 space-y-2">
                              <p>
                                <span className="text-muted-foreground font-semibold">Idea Title:</span>{" "}
                                <span className="font-bold text-slate-900">
                                  {selectedApp.formData.ideaBasics?.title}
                                </span>
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Elevator pitch:</span>{" "}
                                {selectedApp.formData.ideaBasics?.elevatorPitch || "N/A"}
                              </p>
                              <p className="whitespace-pre-wrap">
                                <span className="text-muted-foreground font-semibold">Problem:</span>{" "}
                                {selectedApp.formData.ideaBasics?.problemStatement || "N/A"}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Target Audience:</span>{" "}
                                {selectedApp.formData.ideaBasics?.targetAudience || "N/A"}
                              </p>
                              <p className="whitespace-pre-wrap">
                                <span className="text-muted-foreground font-semibold">Solution detail:</span>{" "}
                                {selectedApp.formData.solutionDetails?.ideaDetails}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Key features:</span>{" "}
                                {selectedApp.formData.solutionDetails?.keyFeatures}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Why will it work:</span>{" "}
                                {selectedApp.formData.solutionDetails?.whyWillWork}
                              </p>
                            </div>
                          </div>

                          {/* Problem Understanding & validation */}
                          <div className="space-y-2">
                            <h5 className="font-bold text-slate-800 text-sm">3. Validation & Understanding</h5>
                            <div className="pl-3 border-l-2 border-slate-200 space-y-2">
                              <p>
                                <span className="text-muted-foreground font-semibold">Why does problem exist:</span>{" "}
                                {selectedApp.formData.problemUnderstanding?.whyExists}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Current Solutions:</span>{" "}
                                {selectedApp.formData.problemUnderstanding?.currentSolutions}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Current Solutions flaws:</span>{" "}
                                {selectedApp.formData.problemUnderstanding?.currentSolutionsCons}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Talked to users:</span>{" "}
                                {selectedApp.formData.validationLight?.talkedToUsers}{" "}
                                {selectedApp.formData.validationLight?.talkedToUsersInsights
                                  ? `(Insights: ${selectedApp.formData.validationLight.talkedToUsersInsights})`
                                  : ""}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Secondary research done:</span>{" "}
                                {selectedApp.formData.validationLight?.researchDone || "N/A"}
                              </p>
                            </div>
                          </div>

                          {/* Team & commitment */}
                          <div className="space-y-2">
                            <h5 className="font-bold text-slate-800 text-sm">4. Team, commitment & support</h5>
                            <div className="pl-3 border-l-2 border-slate-200 space-y-2">
                              <p>
                                <span className="text-muted-foreground font-semibold">Team layout:</span>{" "}
                                {selectedApp.formData.teamCollaboration?.teamType}{" "}
                                {selectedApp.formData.teamCollaboration?.lookingForCofounders === "Yes"
                                  ? "(Looking for Co-founders)"
                                  : ""}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Preferred roles:</span>{" "}
                                {selectedApp.formData.teamCollaboration?.preferredRoles || "N/A"}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Commitment:</span>{" "}
                                {selectedApp.formData.interestCommitment?.hoursPerWeek} hours per week
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Incubation Support Needed:</span>{" "}
                                {(selectedApp.formData.supportNeeded?.supportOptions || []).join(", ") || "N/A"}
                              </p>
                              <p>
                                <span className="text-muted-foreground font-semibold">Selection Pitch:</span>{" "}
                                {selectedApp.formData.finalFilter?.whySelect}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </DialogContent>
              )}
            </Dialog>

            {/* Change Status Dialog Form */}
            <Dialog open={statusDialogOpen} onOpenChange={setStatusDialogOpen}>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Update Incubation Status</DialogTitle>
                </DialogHeader>

                {selectedApp && (
                  <div className="space-y-4 py-2 text-sm">
                    <div>
                      <Label htmlFor="statusSelect">Application status</Label>
                      <Select
                        value={statusForm.status}
                        onValueChange={(v) => setStatusForm((prev) => ({ ...prev, status: v }))}
                      >
                        <SelectTrigger className="mt-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Submitted">Submitted</SelectItem>
                          <SelectItem value="Under Review">Under Review</SelectItem>
                          <SelectItem value="Shortlisted">Shortlisted</SelectItem>
                          <SelectItem value="Interview / Discussion">Interview / Discussion</SelectItem>
                          <SelectItem value="Approved">Approved</SelectItem>
                          <SelectItem value="Incubated">Incubated</SelectItem>
                          <SelectItem value="Rejected">Rejected</SelectItem>
                          <SelectItem value="On Hold">On Hold</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label htmlFor="statusNote">Timeline Update Note (Visible to applicant) *</Label>
                      <Textarea
                        id="statusNote"
                        required
                        value={statusForm.note}
                        onChange={(e) => setStatusForm((prev) => ({ ...prev, note: e.target.value }))}
                        placeholder="e.g. Incubation review completed, scheduled interview for 22nd Aug..."
                        rows={3}
                        className="mt-1"
                      />
                    </div>
                  </div>
                )}

                <DialogFooter className="border-t pt-4">
                  <Button variant="outline" onClick={() => setStatusDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    onClick={async () => {
                      if (!statusForm.note.trim()) {
                        toast({
                          title: "Required Field",
                          description: "Please enter a timeline note.",
                          variant: "destructive",
                        });
                        return;
                      }
                      try {
                        await startupsAPI.updateAdminStatus(selectedApp._id, statusForm);
                        // Refresh all applications and details
                        await fetchAdminStartups();
                        const detailsRes = await startupsAPI.getAdminDetails(selectedApp._id);
                        if (detailsRes && detailsRes.application) {
                          setSelectedApp(detailsRes.application);
                        }
                        setStatusDialogOpen(false);
                        toast({ title: "Status Updated Successfully!" });
                      } catch (e) {
                        toast({ title: "Failed to update status", variant: "destructive" });
                      }
                    }}
                  >
                    Update Status
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {/* Publishing Settings Dialog Form */}
            <Dialog open={publishingDialogOpen} onOpenChange={setPublishingDialogOpen}>
              <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Venture Publishing Preferences</DialogTitle>
                </DialogHeader>

                <div className="space-y-4 py-2 text-sm">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="flex items-center gap-2 pt-6">
                      <input
                        type="checkbox"
                        id="publishCheck"
                        checked={publishForm.published}
                        onChange={(e) => setPublishForm((prev: any) => ({ ...prev, published: e.target.checked }))}
                        className="w-4 h-4 rounded border-border"
                      />
                      <label
                        htmlFor="publishCheck"
                        className="font-semibold cursor-pointer select-none text-foreground"
                      >
                        Publish to Public Directory
                      </label>
                    </div>
                    <div>
                      <Label htmlFor="pubCategory">Directory Category</Label>
                      <Select
                        value={publishForm.publishedCategory}
                        onValueChange={(v) => setPublishForm((prev: any) => ({ ...prev, publishedCategory: v }))}
                      >
                        <SelectTrigger className="mt-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Student">Student Startup</SelectItem>
                          <SelectItem value="Faculty">Faculty Startup</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="border border-border p-4 rounded-xl space-y-4 bg-slate-50">
                    <span className="text-xs font-bold text-slate-700 block uppercase border-b pb-1">
                      Public Startup Profile details
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="pubName" className="text-xs font-semibold">
                          Startup Name *
                        </Label>
                        <Input
                          id="pubName"
                          value={publishForm.publicProfile.startupName}
                          onChange={(e) =>
                            setPublishForm((prev: any) => ({
                              ...prev,
                              publicProfile: { ...prev.publicProfile, startupName: e.target.value },
                            }))
                          }
                          className="mt-1 bg-white h-9 text-xs"
                        />
                      </div>
                      <div>
                        <Label htmlFor="pubFounder" className="text-xs font-semibold">
                          Founder Names *
                        </Label>
                        <Input
                          id="pubFounder"
                          value={publishForm.publicProfile.founder}
                          onChange={(e) =>
                            setPublishForm((prev: any) => ({
                              ...prev,
                              publicProfile: { ...prev.publicProfile, founder: e.target.value },
                            }))
                          }
                          className="mt-1 bg-white h-9 text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="pubSector" className="text-xs font-semibold">
                          Venture Sector *
                        </Label>
                        <Input
                          id="pubSector"
                          value={publishForm.publicProfile.sector}
                          onChange={(e) =>
                            setPublishForm((prev: any) => ({
                              ...prev,
                              publicProfile: { ...prev.publicProfile, sector: e.target.value },
                            }))
                          }
                          placeholder="e.g. AI / EdTech"
                          className="mt-1 bg-white h-9 text-xs"
                        />
                      </div>
                      <div>
                        <Label htmlFor="pubStage" className="text-xs font-semibold">
                          Current Stage *
                        </Label>
                        <Input
                          id="pubStage"
                          value={publishForm.publicProfile.currentStage}
                          onChange={(e) =>
                            setPublishForm((prev: any) => ({
                              ...prev,
                              publicProfile: { ...prev.publicProfile, currentStage: e.target.value },
                            }))
                          }
                          className="mt-1 bg-white h-9 text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="pubLogo" className="text-xs font-semibold">
                        Logo Image URL
                      </Label>
                      <div className="flex gap-2 mt-1">
                        <Input
                          id="pubLogo"
                          value={publishForm.publicProfile.logo}
                          onChange={(e) =>
                            setPublishForm((prev: any) => ({
                              ...prev,
                              publicProfile: { ...prev.publicProfile, logo: e.target.value },
                            }))
                          }
                          placeholder="https://..."
                          className="bg-white h-9 text-xs flex-grow"
                        />
                        <Input
                          type="file"
                          accept="image/*"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              const res = await uploadsAPI.uploadResourceFile(file);
                              if (res && res.url) {
                                setPublishForm((prev: any) => ({
                                  ...prev,
                                  publicProfile: { ...prev.publicProfile, logo: res.url },
                                }));
                                toast({ title: "Logo Uploaded!" });
                              }
                            } catch (e) {
                              toast({ title: "Upload Failed", variant: "destructive" });
                            }
                          }}
                          className="w-32 bg-white text-xs h-9"
                        />
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="pubDesc" className="text-xs font-semibold">
                        Short Summary description *
                      </Label>
                      <Input
                        id="pubDesc"
                        value={publishForm.publicProfile.shortDescription}
                        onChange={(e) =>
                          setPublishForm((prev: any) => ({
                            ...prev,
                            publicProfile: { ...prev.publicProfile, shortDescription: e.target.value },
                          }))
                        }
                        className="mt-1 bg-white h-9 text-xs"
                      />
                    </div>

                    <div>
                      <Label htmlFor="pubProblem" className="text-xs font-semibold">
                        Problem Solved
                      </Label>
                      <Textarea
                        id="pubProblem"
                        value={publishForm.publicProfile.problem}
                        onChange={(e) =>
                          setPublishForm((prev: any) => ({
                            ...prev,
                            publicProfile: { ...prev.publicProfile, problem: e.target.value },
                          }))
                        }
                        rows={2}
                        className="mt-1 bg-white text-xs"
                      />
                    </div>

                    <div>
                      <Label htmlFor="pubSolution" className="text-xs font-semibold">
                        Solution Provided
                      </Label>
                      <Textarea
                        id="pubSolution"
                        value={publishForm.publicProfile.solution}
                        onChange={(e) =>
                          setPublishForm((prev: any) => ({
                            ...prev,
                            publicProfile: { ...prev.publicProfile, solution: e.target.value },
                          }))
                        }
                        rows={2}
                        className="mt-1 bg-white text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="pubWeb" className="text-xs font-semibold">
                          Website URL
                        </Label>
                        <Input
                          id="pubWeb"
                          value={publishForm.publicProfile.website}
                          onChange={(e) =>
                            setPublishForm((prev: any) => ({
                              ...prev,
                              publicProfile: { ...prev.publicProfile, website: e.target.value },
                            }))
                          }
                          className="mt-1 bg-white h-9 text-xs"
                        />
                      </div>
                      <div>
                        <Label htmlFor="pubIncInfo" className="text-xs font-semibold">
                          Incubation details (optional)
                        </Label>
                        <Input
                          id="pubIncInfo"
                          value={publishForm.publicProfile.incubationInfo}
                          onChange={(e) =>
                            setPublishForm((prev: any) => ({
                              ...prev,
                              publicProfile: { ...prev.publicProfile, incubationInfo: e.target.value },
                            }))
                          }
                          placeholder="e.g. Incubated under CMRIT HI scheme"
                          className="mt-1 bg-white h-9 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <DialogFooter className="border-t pt-4">
                  <Button variant="outline" onClick={() => setPublishingDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    onClick={async () => {
                      try {
                        await startupsAPI.updateAdminPublish(selectedApp._id, publishForm);
                        // Refresh details
                        await fetchAdminStartups();
                        const detailsRes = await startupsAPI.getAdminDetails(selectedApp._id);
                        if (detailsRes && detailsRes.application) {
                          setSelectedApp(detailsRes.application);
                        }
                        setPublishingDialogOpen(false);
                        toast({ title: "Publishing details saved!" });
                      } catch (e) {
                        toast({ title: "Failed to update publishing info", variant: "destructive" });
                      }
                    }}
                  >
                    Save Preferences
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;
