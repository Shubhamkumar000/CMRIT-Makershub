import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import AdminBookingsPage from "@/features/admin/bookings/AdminBookingsPage";
import AdminInventoryPage from "@/features/admin/inventory/AdminInventoryPage";
import AdminLayout from "@/features/admin/layout/AdminLayout";
import AdminDashboard from "@/features/admin/pages/AdminDashboard";
import AdminSettingsPage from "@/features/admin/settings/AdminSettingsPage";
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
import MsmeDashboard from "@/features/msme/pages/MsmeDashboard";
import MsmeHi from "@/features/msme/pages/MsmeHi";
import MsmeOnboard from "@/features/msme/pages/MsmeOnboard";
import CompleteProfilePage from "@/features/profile/pages/CompleteProfilePage";
import ProfilePage from "@/features/profile/pages/ProfilePage";
import ResourceDetails from "@/features/resources/pages/ResourceDetails";
import Resources from "@/features/resources/pages/Resources";
import FacultyStartups from "@/features/startups/pages/FacultyStartups";
import IdeaApplication from "@/features/startups/pages/IdeaApplication";
import StartupApplication from "@/features/startups/pages/StartupApplication";
import StudentStartups from "@/features/startups/pages/StudentStartups";
import ReportIssue from "@/features/tickets/pages/ReportIssue";
import TicketPage from "@/features/tickets/pages/TicketPage";
import { RequireAdmin, RequireAuth, RequireMember } from "./guards";
import NotFound from "./NotFound";

const queryClient = new QueryClient({
  defaultOptions: {
    // Errors are shown by the page; one retry covers a cold start of the free API host.
    queries: { retry: 1, staleTime: 15_000 },
  },
});

const member = (page: ReactNode) => <RequireMember>{page}</RequireMember>;
const signedIn = (page: ReactNode) => <RequireAuth>{page}</RequireAuth>;

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            {/* Public */}
            <Route path="/" element={<HomePage />} />
            <Route path="/book" element={<BookPage />} />
            <Route path="/apply/startup" element={<StartupApplication />} />
            <Route path="/apply/idea" element={<IdeaApplication />} />
            <Route path="/startups/student" element={<StudentStartups />} />
            <Route path="/startups/faculty" element={<FacultyStartups />} />
            <Route path="/msme-hi" element={<MsmeHi />} />
            <Route path="/resources" element={<Resources />} />
            <Route path="/resources/:id" element={<ResourceDetails />} />

            {/* Accounts */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/complete-profile" element={signedIn(<CompleteProfilePage />)} />
            <Route path="/profile" element={signedIn(<ProfilePage />)} />

            {/* Members: students, faculty and visitors */}
            <Route path="/dashboard" element={member(<DashboardPage />)} />
            <Route path="/book/:itemId" element={member(<BookItemPage />)} />
            <Route path="/report" element={member(<ReportIssue />)} />
            <Route path="/tickets/:id" element={member(<TicketPage />)} />
            <Route path="/msme/onboard" element={member(<MsmeOnboard />)} />
            <Route path="/msme/dashboard" element={signedIn(<MsmeDashboard />)} />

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
              <Route index element={<Navigate to="/admin/bookings" replace />} />
              <Route path="bookings" element={<AdminBookingsPage />} />
              <Route path="tickets" element={<AdminTicketsPage />} />
              <Route path="tickets/:id" element={<AdminTicketPage />} />
              <Route path="inventory" element={<AdminInventoryPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
              {/* Startups, events, resources and MSME, until they get their own pages */}
              <Route path="dashboard" element={<AdminDashboard />} />
            </Route>

            {/* Old addresses, kept so bookmarks and links keep working */}
            <Route path="/student/login" element={<Navigate to="/login" replace />} />
            <Route path="/student/dashboard" element={<Navigate to="/dashboard" replace />} />
            <Route path="/student/report" element={<Navigate to="/report" replace />} />
            <Route path="/hardware" element={<Navigate to="/book" replace />} />
            <Route path="/book/3d-printing" element={<Navigate to="/book" replace />} />
            <Route path="/book/laser-printing" element={<Navigate to="/book" replace />} />
            <Route path="/book/makerspace" element={<Navigate to="/book" replace />} />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
