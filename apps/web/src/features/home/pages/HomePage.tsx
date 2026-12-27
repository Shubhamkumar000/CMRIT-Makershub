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
import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const HomePage = () => {
  // Arriving from another page at /#about, /#events…: scroll to that section once it has rendered (the events
  // load from the server, so try again briefly).
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        window.clearInterval(timer);
      } else if (++tries > 20) window.clearInterval(timer);
    }, 100);
    return () => window.clearInterval(timer);
  }, [hash]);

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
