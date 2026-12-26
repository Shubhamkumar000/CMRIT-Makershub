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
