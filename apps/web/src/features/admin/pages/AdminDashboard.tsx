import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Wrench, CalendarPlus, Pencil, X, Plus, Building2, ClipboardList } from "lucide-react";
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
import campusBg from "@/assets/campus-bg.jpg";
import { eventsAPI } from "@/features/events/api";
import { uploadsAPI } from "@/features/uploads/api";
import { msmeAPI } from "@/features/msme/api";
import { resourcesAPI } from "@/features/resources/api";
import { type CampusEvent } from "@/features/events/types";

const emptyEvent = { date: "", title: "", desc: "", time: "", venue: "", image: "" };

const AdminDashboard = () => {
  const { toast } = useToast();
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [searchParams] = useSearchParams();
  const activeTab =
    (["events", "msme", "resources"] as const).find((tab) => tab === searchParams.get("tab")) ?? "events";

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

  // Loads only the open tab's data.
  const refreshActiveTabData = async () => {
    const loaders = {
      events: fetchEvents,
      msme: fetchMsmes,
      resources: fetchAdminResources,
    };
    await loaders[activeTab]();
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
    const interval = setInterval(refresh, 60_000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload when the tab changes
  }, [activeTab]);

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

  return (
    <div className="space-y-6">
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
                      Reference ID: <span className="font-bold text-primary font-mono">{selectedMsme.referenceId}</span>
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
              <span className="text-xs text-muted-foreground uppercase font-bold text-slate-500">Total Resources</span>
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
                        (r.tags && r.tags.some((t: string) => t.toLowerCase().includes(resourceSearch.toLowerCase())));
                      const matchesCategory = resourceCategoryFilter === "all" || r.category === resourceCategoryFilter;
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
    </div>
  );
};

export default AdminDashboard;
