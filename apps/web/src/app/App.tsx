import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import HomePage from "@/features/home/pages/HomePage";
import NotFound from "./NotFound";
import Book3DPrinting from "@/features/bookings/pages/Book3DPrinting";
import BookLaserPrinting from "@/features/bookings/pages/BookLaserPrinting";
import BookMakerSpace from "@/features/bookings/pages/BookMakerSpace";
import Hardware from "@/features/inventory/pages/Hardware";
import AdminLogin from "@/features/auth/pages/AdminLogin";
import AdminDashboard from "@/features/admin/pages/AdminDashboard";
import StudentLogin from "@/features/auth/pages/StudentLogin";
import StudentDashboard from "@/features/student/pages/StudentDashboard";
import ReportIssue from "@/features/tickets/pages/ReportIssue";
import StartupApplication from "@/features/startups/pages/StartupApplication";
import IdeaApplication from "@/features/startups/pages/IdeaApplication";
import StudentStartups from "@/features/startups/pages/StudentStartups";
import FacultyStartups from "@/features/startups/pages/FacultyStartups";
import MsmeHi from "@/features/msme/pages/MsmeHi";
import MsmeOnboard from "@/features/msme/pages/MsmeOnboard";
import MsmeDashboard from "@/features/msme/pages/MsmeDashboard";
import Resources from "@/features/resources/pages/Resources";
import ResourceDetails from "@/features/resources/pages/ResourceDetails";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/book/3d-printing" element={<Book3DPrinting />} />
          <Route path="/book/laser-printing" element={<BookLaserPrinting />} />
          <Route path="/book/makerspace" element={<BookMakerSpace />} />
          <Route path="/hardware" element={<Hardware />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/student/login" element={<StudentLogin />} />
          <Route path="/student/dashboard" element={<StudentDashboard />} />
          <Route path="/student/report" element={<ReportIssue />} />
          <Route path="/apply/startup" element={<StartupApplication />} />
          <Route path="/apply/idea" element={<IdeaApplication />} />
          <Route path="/startups/student" element={<StudentStartups />} />
          <Route path="/startups/faculty" element={<FacultyStartups />} />
          <Route path="/msme-hi" element={<MsmeHi />} />
          <Route path="/msme/onboard" element={<MsmeOnboard />} />
          <Route path="/msme/dashboard" element={<MsmeDashboard />} />
          <Route path="/resources" element={<Resources />} />
          <Route path="/resources/:id" element={<ResourceDetails />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
