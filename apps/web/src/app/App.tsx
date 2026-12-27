import { ScrollManager } from "@/components/layout/ScrollManager";
import { MotionProvider, RouteFade } from "@/components/motion";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/features/auth/AuthProvider";
import LoginPage from "@/features/auth/pages/LoginPage";
import HomePage from "@/features/home/pages/HomePage";
import { PendingInvitesPrompt } from "@/features/startups/components/PendingInvitesPrompt";
import { RedirectAdmin, RequireAdmin, RequireAuth, RequireMember } from "./guards";
import { lazyPage } from "./lazyPage";
import NotFound from "./NotFound";
import { PageTitle } from "./PageTitle";
import { ApiError } from "@/lib/http";

// Pages load on demand (see lazyPage); the home, login and not-found pages ship in the first download.
const AdminBookingsPage = lazyPage(() => import("@/features/admin/bookings/AdminBookingsPage"));
const AdminInventoryPage = lazyPage(() => import("@/features/admin/inventory/AdminInventoryPage"));
const AdminLayout = lazyPage(() => import("@/features/admin/layout/AdminLayout"));
const AdminSettingsPage = lazyPage(() => import("@/features/admin/settings/AdminSettingsPage"));
const AdminDecisionsPage = lazyPage(() => import("@/features/admin/decisions/AdminDecisionsPage"));
const AdminTicketPage = lazyPage(() => import("@/features/admin/tickets/AdminTicketPage"));
const AdminTicketsPage = lazyPage(() => import("@/features/admin/tickets/AdminTicketsPage"));
const AdminUsersPage = lazyPage(() => import("@/features/admin/users/AdminUsersPage"));
const AdminLogin = lazyPage(() => import("@/features/auth/pages/AdminLogin"));
const VerifyEmailPage = lazyPage(() => import("@/features/auth/pages/VerifyEmailPage"));
const BookItemPage = lazyPage(() => import("@/features/bookings/pages/BookItemPage"));
const BookPage = lazyPage(() => import("@/features/bookings/pages/BookPage"));
const DashboardPage = lazyPage(() => import("@/features/dashboard/DashboardPage"));
const MsmeHi = lazyPage(() => import("@/features/msme/pages/MsmeHi"));
const CompleteProfilePage = lazyPage(() => import("@/features/profile/pages/CompleteProfilePage"));
const ProfilePage = lazyPage(() => import("@/features/profile/pages/ProfilePage"));
const ResourcePage = lazyPage(() => import("@/features/resources/pages/ResourcePage"));
const ResourcesPage = lazyPage(() => import("@/features/resources/pages/ResourcesPage"));
const AdminEventEditor = lazyPage(() => import("@/features/admin/events/AdminEventEditor"));
const AdminEventsPage = lazyPage(() => import("@/features/admin/events/AdminEventsPage"));
const AdminBusinessPage = lazyPage(() => import("@/features/admin/msme/AdminBusinessPage"));
const AdminMsmePage = lazyPage(() => import("@/features/admin/msme/AdminMsmePage"));
const AdminMsmeRequestPage = lazyPage(() => import("@/features/admin/msme/AdminMsmeRequestPage"));
const AdminOverviewPage = lazyPage(() => import("@/features/admin/overview/AdminOverviewPage"));
const AdminResourceEditor = lazyPage(() => import("@/features/admin/resources/AdminResourceEditor"));
const AdminResourcesPage = lazyPage(() => import("@/features/admin/resources/AdminResourcesPage"));
const EventPage = lazyPage(() => import("@/features/events/pages/EventPage"));
const BusinessLayout = lazyPage(() => import("@/features/msme/dashboard/BusinessLayout"));
const MyBusinessRedirect = lazyPage(() => import("@/features/msme/dashboard/BusinessLayout"), "MyBusinessRedirect");
const BusinessMeetings = lazyPage(() => import("@/features/msme/dashboard/sections"), "BusinessMeetings");
const BusinessMessages = lazyPage(() => import("@/features/msme/dashboard/sections"), "BusinessMessages");
const BusinessOverview = lazyPage(() => import("@/features/msme/dashboard/sections"), "BusinessOverview");
const BusinessProfile = lazyPage(() => import("@/features/msme/dashboard/sections"), "BusinessProfile");
const BusinessRequests = lazyPage(() => import("@/features/msme/dashboard/sections"), "BusinessRequests");
const ConnectBusinessPage = lazyPage(() => import("@/features/msme/pages/ConnectBusinessPage"));
const JoinBusinessPage = lazyPage(() => import("@/features/msme/pages/JoinBusinessPage"));
const AdminApplicationPage = lazyPage(() => import("@/features/admin/applications/AdminApplicationPage"));
const AdminApplicationsPage = lazyPage(() => import("@/features/admin/applications/AdminApplicationsPage"));
const AdminMentorsPage = lazyPage(() => import("@/features/admin/mentors/AdminMentorsPage"));
const AdminStartupPage = lazyPage(() => import("@/features/admin/startups/AdminStartupPage"));
const AdminStartupsPage = lazyPage(() => import("@/features/admin/startups/AdminStartupsPage"));
const ApplyChooserPage = lazyPage(() => import("@/features/applications/pages/ApplyChooserPage"));
const ApplyPage = lazyPage(() => import("@/features/applications/pages/ApplyPage"));
const MeetingPage = lazyPage(() => import("@/features/meetings/pages/MeetingPage"));
const StartupLayout = lazyPage(() => import("@/features/startups/dashboard/StartupLayout"));
const BudgetSection = lazyPage(() => import("@/features/startups/dashboard/sections/BudgetSection"), "BudgetSection");
const ConnectSection = lazyPage(
  () => import("@/features/startups/dashboard/sections/ConnectSection"),
  "ConnectSection",
);
const FeedSection = lazyPage(() => import("@/features/startups/dashboard/sections/FeedSection"), "FeedSection");
const MeetingsSection = lazyPage(
  () => import("@/features/startups/dashboard/sections/MeetingsSection"),
  "MeetingsSection",
);
const MentorsSection = lazyPage(
  () => import("@/features/startups/dashboard/sections/MentorsSection"),
  "MentorsSection",
);
const MessagesSection = lazyPage(
  () => import("@/features/startups/dashboard/sections/MessagesSection"),
  "MessagesSection",
);
const OverviewSection = lazyPage(
  () => import("@/features/startups/dashboard/sections/OverviewSection"),
  "OverviewSection",
);
const ProgressSection = lazyPage(
  () => import("@/features/startups/dashboard/sections/ProgressSection"),
  "ProgressSection",
);
const SettingsSection = lazyPage(
  () => import("@/features/startups/dashboard/sections/SettingsSection"),
  "SettingsSection",
);
const TeamSection = lazyPage(() => import("@/features/startups/dashboard/sections/TeamSection"), "TeamSection");
const FeedPage = lazyPage(() => import("@/features/startups/pages/FeedPage"));
const InvitesPage = lazyPage(() => import("@/features/startups/pages/InvitesPage"));
const StartupPublicPage = lazyPage(() => import("@/features/startups/pages/StartupPublicPage"));
const StartupsDirectoryPage = lazyPage(() => import("@/features/startups/pages/StartupsDirectoryPage"));
const ReportIssue = lazyPage(() => import("@/features/tickets/pages/ReportIssue"));
const TicketPage = lazyPage(() => import("@/features/tickets/pages/TicketPage"));

const queryClient = new QueryClient({
  defaultOptions: {
    // Errors are shown by the page. One retry covers a cold start of the free API host; answers like "not found"
    // or "not allowed" (4xx) are final, so the page shows them at once.
    queries: {
      retry: (failures, error) => failures < 1 && !(error instanceof ApiError && error.status < 500),
      staleTime: 15_000,
    },
  },
});

const member = (page: ReactNode) => <RequireMember>{page}</RequireMember>;
const signedIn = (page: ReactNode) => <RequireAuth>{page}</RequireAuth>;
// Pages for members only that the admin account has no use for: the admin is sent to /admin.
const notAdmin = (page: ReactNode) => <RedirectAdmin>{page}</RedirectAdmin>;

// Shown for the moment a page's code is loading.
const PageLoading = () => (
  <div className="flex min-h-screen items-center justify-center" aria-label="Loading">
    <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-primary/20 border-t-primary" />
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <MotionProvider>
            <ScrollManager />
            <PendingInvitesPrompt />
            <PageTitle />
            <RouteFade>
              <Suspense fallback={<PageLoading />}>
                <Routes>
                  {/* Public */}
                  <Route path="/" element={<HomePage />} />
                  <Route path="/book" element={notAdmin(<BookPage />)} />
                  <Route path="/apply" element={notAdmin(<ApplyChooserPage />)} />
                  <Route path="/startups" element={<StartupsDirectoryPage />} />
                  <Route path="/startups/feed" element={<FeedPage />} />
                  <Route path="/startups/:slug" element={<StartupPublicPage />} />
                  <Route path="/msme-hi" element={<MsmeHi />} />
                  <Route path="/resources" element={<ResourcesPage />} />
                  <Route path="/resources/:id" element={<ResourcePage />} />
                  <Route path="/events/:slug" element={<EventPage />} />
                  <Route path="/msme/connect" element={<ConnectBusinessPage />} />
                  <Route path="/business/join" element={<JoinBusinessPage />} />

                  {/* Accounts */}
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/verify-email" element={<VerifyEmailPage />} />
                  <Route path="/complete-profile" element={signedIn(<CompleteProfilePage />)} />
                  <Route path="/profile" element={signedIn(notAdmin(<ProfilePage />))} />

                  {/* Members: students, faculty and visitors */}
                  <Route path="/dashboard" element={member(<DashboardPage />)} />
                  <Route path="/book/:itemId" element={member(<BookItemPage />)} />
                  <Route path="/report" element={member(<ReportIssue />)} />
                  <Route path="/tickets/:id" element={member(<TicketPage />)} />
                  <Route path="/apply/:track" element={member(<ApplyPage />)} />
                  <Route path="/applications/:id/edit" element={member(<ApplyPage />)} />
                  <Route path="/invites" element={member(<InvitesPage />)} />
                  <Route path="/meetings/:id" element={signedIn(<MeetingPage />)} />
                  <Route path="/startup/:slug" element={signedIn(<StartupLayout />)}>
                    <Route index element={<OverviewSection />} />
                    <Route path="progress" element={<ProgressSection />} />
                    <Route path="meetings" element={<MeetingsSection />} />
                    <Route path="mentors" element={<MentorsSection />} />
                    <Route path="team" element={<TeamSection />} />
                    <Route path="budget" element={<BudgetSection />} />
                    <Route path="messages" element={<MessagesSection />} />
                    <Route path="feed" element={<FeedSection />} />
                    <Route path="connect" element={<ConnectSection />} />
                    <Route path="settings" element={<SettingsSection />} />
                  </Route>
                  <Route path="/business" element={signedIn(notAdmin(<MyBusinessRedirect />))} />
                  <Route path="/business/:id" element={signedIn(<BusinessLayout />)}>
                    <Route index element={<BusinessOverview />} />
                    <Route path="requests" element={<BusinessRequests />} />
                    <Route path="meetings" element={<BusinessMeetings />} />
                    <Route path="messages" element={<BusinessMessages />} />
                    <Route path="profile" element={<BusinessProfile />} />
                  </Route>

                  {/* Admin */}
                  <Route path="/admin/login" element={<AdminLogin />} />
                  <Route
                    path="/admin"
                    element={
                      <RequireAdmin>
                        <AdminLayout />
                      </RequireAdmin>
                    }
                  >
                    <Route index element={<AdminOverviewPage />} />
                    <Route path="bookings" element={<AdminBookingsPage />} />
                    <Route path="tickets" element={<AdminTicketsPage />} />
                    <Route path="tickets/:id" element={<AdminTicketPage />} />
                    <Route path="decisions" element={<AdminDecisionsPage />} />
                    <Route path="applications" element={<AdminApplicationsPage />} />
                    <Route path="applications/:id" element={<AdminApplicationPage />} />
                    <Route path="startups" element={<AdminStartupsPage />} />
                    <Route path="startups/:id" element={<AdminStartupPage />} />
                    <Route path="mentors" element={<AdminMentorsPage />} />
                    <Route path="events" element={<AdminEventsPage />} />
                    <Route path="events/:id" element={<AdminEventEditor />} />
                    <Route path="resources" element={<AdminResourcesPage />} />
                    <Route path="resources/:id" element={<AdminResourceEditor />} />
                    <Route path="msme" element={<AdminMsmePage />} />
                    <Route path="msme/requests/:id" element={<AdminMsmeRequestPage />} />
                    <Route path="msme/businesses/:id" element={<AdminBusinessPage />} />
                    <Route path="inventory" element={<AdminInventoryPage />} />
                    <Route path="users" element={<AdminUsersPage />} />
                    <Route path="settings" element={<AdminSettingsPage />} />
                    <Route path="dashboard" element={<Navigate to="/admin" replace />} />
                  </Route>

                  {/* Old addresses, kept so bookmarks and links keep working */}
                  <Route path="/student/login" element={<Navigate to="/login" replace />} />
                  <Route path="/student/dashboard" element={<Navigate to="/dashboard" replace />} />
                  <Route path="/student/report" element={<Navigate to="/report" replace />} />
                  {/* Addresses people type or bookmark */}
                  <Route path="/register" element={<Navigate to="/login?mode=register" replace />} />
                  <Route path="/signup" element={<Navigate to="/login?mode=register" replace />} />
                  <Route path="/forgot-password" element={<Navigate to="/login" replace />} />
                  <Route path="/reset-password" element={<Navigate to="/login" replace />} />
                  <Route path="/about" element={<Navigate to="/#about" replace />} />
                  <Route path="/contact" element={<Navigate to="/#contact" replace />} />
                  <Route path="/events" element={<Navigate to="/#events" replace />} />
                  <Route path="/hardware" element={<Navigate to="/book" replace />} />
                  <Route path="/book/3d-printing" element={<Navigate to="/book" replace />} />
                  <Route path="/book/laser-printing" element={<Navigate to="/book" replace />} />
                  <Route path="/book/makerspace" element={<Navigate to="/book" replace />} />
                  <Route path="/startups/student" element={<Navigate to="/startups" replace />} />
                  <Route path="/startups/faculty" element={<Navigate to="/startups" replace />} />
                  <Route path="/msme/onboard" element={<Navigate to="/msme/connect" replace />} />
                  <Route path="/msme/dashboard" element={<Navigate to="/business" replace />} />

                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </RouteFade>
          </MotionProvider>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
