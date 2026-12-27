import { ScrollManager } from "@/components/layout/ScrollManager";
import { MotionProvider, RouteFade } from "@/components/motion";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import AdminBookingsPage from "@/features/admin/bookings/AdminBookingsPage";
import AdminInventoryPage from "@/features/admin/inventory/AdminInventoryPage";
import AdminLayout from "@/features/admin/layout/AdminLayout";
import AdminSettingsPage from "@/features/admin/settings/AdminSettingsPage";
import AdminDecisionsPage from "@/features/admin/decisions/AdminDecisionsPage";
import AdminTicketPage from "@/features/admin/tickets/AdminTicketPage";
import AdminTicketsPage from "@/features/admin/tickets/AdminTicketsPage";
import AdminUsersPage from "@/features/admin/users/AdminUsersPage";
import { AuthProvider } from "@/features/auth/AuthProvider";
import AdminLogin from "@/features/auth/pages/AdminLogin";
import LoginPage from "@/features/auth/pages/LoginPage";
import VerifyEmailPage from "@/features/auth/pages/VerifyEmailPage";
import BookItemPage from "@/features/bookings/pages/BookItemPage";
import BookPage from "@/features/bookings/pages/BookPage";
import DashboardPage from "@/features/dashboard/DashboardPage";
import HomePage from "@/features/home/pages/HomePage";
import MsmeHi from "@/features/msme/pages/MsmeHi";
import CompleteProfilePage from "@/features/profile/pages/CompleteProfilePage";
import ProfilePage from "@/features/profile/pages/ProfilePage";
import ResourcePage from "@/features/resources/pages/ResourcePage";
import ResourcesPage from "@/features/resources/pages/ResourcesPage";
import AdminEventEditor from "@/features/admin/events/AdminEventEditor";
import AdminEventsPage from "@/features/admin/events/AdminEventsPage";
import AdminBusinessPage from "@/features/admin/msme/AdminBusinessPage";
import AdminMsmePage from "@/features/admin/msme/AdminMsmePage";
import AdminMsmeRequestPage from "@/features/admin/msme/AdminMsmeRequestPage";
import AdminOverviewPage from "@/features/admin/overview/AdminOverviewPage";
import AdminResourceEditor from "@/features/admin/resources/AdminResourceEditor";
import AdminResourcesPage from "@/features/admin/resources/AdminResourcesPage";
import EventPage from "@/features/events/pages/EventPage";
import BusinessLayout, { MyBusinessRedirect } from "@/features/msme/dashboard/BusinessLayout";
import {
  BusinessMeetings,
  BusinessMessages,
  BusinessOverview,
  BusinessProfile,
  BusinessRequests,
} from "@/features/msme/dashboard/sections";
import ConnectBusinessPage from "@/features/msme/pages/ConnectBusinessPage";
import JoinBusinessPage from "@/features/msme/pages/JoinBusinessPage";
import AdminApplicationPage from "@/features/admin/applications/AdminApplicationPage";
import AdminApplicationsPage from "@/features/admin/applications/AdminApplicationsPage";
import AdminMentorsPage from "@/features/admin/mentors/AdminMentorsPage";
import AdminStartupPage from "@/features/admin/startups/AdminStartupPage";
import AdminStartupsPage from "@/features/admin/startups/AdminStartupsPage";
import ApplyChooserPage from "@/features/applications/pages/ApplyChooserPage";
import ApplyPage from "@/features/applications/pages/ApplyPage";
import MeetingPage from "@/features/meetings/pages/MeetingPage";
import { PendingInvitesPrompt } from "@/features/startups/components/PendingInvitesPrompt";
import StartupLayout from "@/features/startups/dashboard/StartupLayout";
import { BudgetSection } from "@/features/startups/dashboard/sections/BudgetSection";
import { ConnectSection } from "@/features/startups/dashboard/sections/ConnectSection";
import { FeedSection } from "@/features/startups/dashboard/sections/FeedSection";
import { MeetingsSection } from "@/features/startups/dashboard/sections/MeetingsSection";
import { MentorsSection } from "@/features/startups/dashboard/sections/MentorsSection";
import { MessagesSection } from "@/features/startups/dashboard/sections/MessagesSection";
import { OverviewSection } from "@/features/startups/dashboard/sections/OverviewSection";
import { ProgressSection } from "@/features/startups/dashboard/sections/ProgressSection";
import { SettingsSection } from "@/features/startups/dashboard/sections/SettingsSection";
import { TeamSection } from "@/features/startups/dashboard/sections/TeamSection";
import FeedPage from "@/features/startups/pages/FeedPage";
import InvitesPage from "@/features/startups/pages/InvitesPage";
import StartupPublicPage from "@/features/startups/pages/StartupPublicPage";
import StartupsDirectoryPage from "@/features/startups/pages/StartupsDirectoryPage";
import ReportIssue from "@/features/tickets/pages/ReportIssue";
import TicketPage from "@/features/tickets/pages/TicketPage";
import { RedirectAdmin, RequireAdmin, RequireAuth, RequireMember } from "./guards";
import NotFound from "./NotFound";
import { PageTitle } from "./PageTitle";
import { ApiError } from "@/lib/http";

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
            </RouteFade>
          </MotionProvider>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
