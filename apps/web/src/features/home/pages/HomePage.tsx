import Navbar from "@/components/layout/Navbar";
import HeroSection from "@/features/home/components/HeroSection";
import AboutHighlightsSection from "@/features/home/components/AboutHighlightsSection";
import IdeaJumpInCtaSection from "@/features/home/components/IdeaJumpInCtaSection";
import FindServiceSection from "@/features/home/components/FindServiceSection";
import SchoolsSection from "@/features/home/components/SchoolsSection";
import SectorsMarquee from "@/features/home/components/SectorsMarquee";
import OfferSection from "@/features/home/components/OfferSection";
import EventsSection from "@/features/events/components/EventsSection";
import Footer from "@/components/layout/Footer";
import { CampusBackdrop } from "@/components/layout/CampusBackdrop";
import { FeedLauncher } from "@/features/startups/feed/FeedLauncher";

const HomePage = () => {
  return (
    <div className="relative min-h-screen">
      <CampusBackdrop />
      <Navbar />
      <HeroSection />
      <SectorsMarquee />
      <AboutHighlightsSection />
      <OfferSection />
      <FindServiceSection />
      <SchoolsSection />
      <EventsSection />
      <IdeaJumpInCtaSection />
      <div className="h-8" />
      <Footer />
      <FeedLauncher />
    </div>
  );
};

export default HomePage;
