import Navbar from "@/components/layout/Navbar";
import HeroSection from "@/features/home/components/HeroSection";
import AboutHighlightsSection from "@/features/home/components/AboutHighlightsSection";
import IdeaJumpInCtaSection from "@/features/home/components/IdeaJumpInCtaSection";
import FindServiceSection from "@/features/home/components/FindServiceSection";
import SchoolsSection from "@/features/home/components/SchoolsSection";
import EventsSection from "@/features/events/components/EventsSection";
import Footer from "@/components/layout/Footer";
import { FeedLauncher } from "@/features/startups/feed/FeedLauncher";
import campusBg from "@/assets/campus-bg.jpg";

const HomePage = () => {
  return (
    <div className="relative min-h-screen">
      <div className="fixed inset-0 -z-10">
        <img src={campusBg} alt="" className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-background/60 backdrop-blur-[2px]" />
      </div>

      <Navbar />
      <HeroSection />
      <AboutHighlightsSection />
      <IdeaJumpInCtaSection />
      <FindServiceSection />
      <SchoolsSection />
      <EventsSection />
      <Footer />
      <FeedLauncher />
    </div>
  );
};

export default HomePage;
