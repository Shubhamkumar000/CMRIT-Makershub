import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import AdminDashboard from "@/features/admin/pages/AdminDashboard";
import AdminUsersPage from "@/features/admin/users/AdminUsersPage";
import { AuthProvider } from "@/features/auth/AuthProvider";
import AdminLogin from "@/features/auth/pages/AdminLogin";
import LoginPage from "@/features/auth/pages/LoginPage";
import VerifyEmailPage from "@/features/auth/pages/VerifyEmailPage";
import Book3DPrinting from "@/features/bookings/pages/Book3DPrinting";
import BookLaserPrinting from "@/features/bookings/pages/BookLaserPrinting";
import BookMakerSpace from "@/features/bookings/pages/BookMakerSpace";
import HomePage from "@/features/home/pages/HomePage";
import Hardware from "@/features/inventory/pages/Hardware";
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
import StudentDashboard from "@/features/student/pages/StudentDashboard";
import ReportIssue from "@/features/tickets/pages/ReportIssue";
import { RequireAdmin, RequireAuth, RequireMember } from "./guards";
import NotFound from "./NotFound";

const queryClient = new QueryClient();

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
            <Route path="/hardware" element={<Hardware />} />
            <Route path="/apply/startup" element={<StartupApplication />} />
            <Route path="/apply/idea" element={<IdeaApplication />} />
            <Route path="/startups/student" element={<StudentStartups />} />
            <Route path="/startups/faculty" element={<FacultyStartups />} />
            <Route path="/msme-hi" element={<MsmeHi />} />
            <Route path="/resources" element={<Resources />} />
            <Route path="/resources/:id" element={<ResourceDetails />} />

            {/* Accounts */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/student/login" element={<Navigate to="/login" replace />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route
              path="/complete-profile"
              element={
                <RequireAuth>
                  <CompleteProfilePage />
                </RequireAuth>
              }
            />
            <Route
              path="/profile"
              element={
                <RequireAuth>
                  <ProfilePage />
                </RequireAuth>
              }
            />

            {/* Members: students, faculty and visitors */}
            <Route
              path="/student/dashboard"
              element={
                <RequireMember>
                  <StudentDashboard />
                </RequireMember>
              }
            />
            <Route
              path="/student/report"
              element={
                <RequireMember>
                  <ReportIssue />
                </RequireMember>
              }
            />
            <Route
              path="/book/3d-printing"
              element={
                <RequireMember>
                  <Book3DPrinting />
                </RequireMember>
              }
            />
            <Route
              path="/book/laser-printing"
              element={
                <RequireMember>
                  <BookLaserPrinting />
                </RequireMember>
              }
            />
            <Route
              path="/book/makerspace"
              element={
                <RequireMember>
                  <BookMakerSpace />
                </RequireMember>
              }
            />
            <Route
              path="/msme/onboard"
              element={
                <RequireMember>
                  <MsmeOnboard />
                </RequireMember>
              }
            />
            <Route
              path="/msme/dashboard"
              element={
                <RequireAuth>
                  <MsmeDashboard />
                </RequireAuth>
              }
            />

            {/* Admin */}
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route
              path="/admin/dashboard"
              element={
                <RequireAdmin>
                  <AdminDashboard />
                </RequireAdmin>
              }
            />
            <Route
              path="/admin/users"
              element={
                <RequireAdmin>
                  <AdminUsersPage />
                </RequireAdmin>
              }
            />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
