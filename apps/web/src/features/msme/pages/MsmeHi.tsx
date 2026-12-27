import { useNavigate } from "react-router-dom";
import { ArrowRight, Landmark } from "lucide-react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { CampusBackdrop } from "@/components/layout/CampusBackdrop";
import { photos } from "@/lib/photos";
import { Panel } from "@/components/layout/Panel";
import { Reveal, SectionHeading, Stagger, StaggerItem } from "@/components/motion";

const supportCategories = [
  {
    photo: photos.printing3d,
    title: "Product Prototyping",
    desc: "Access labs, equipment and technical expertise for developing and testing prototypes.",
  },
  {
    photo: photos.computers,
    title: "Technology Support",
    desc: "Get assistance with software development, AI/ML, IoT and other technical requirements.",
  },
  {
    photo: photos.coworkers,
    title: "Student Talent",
    desc: "Connect MSMEs with CMRIT students for internships, projects and technical assistance.",
  },
  {
    photo: photos.mentoring,
    title: "Mentorship",
    desc: "Connect entrepreneurs with faculty and industry mentors.",
  },
  {
    photo: photos.startupTeam,
    title: "Funding & Government Schemes",
    desc: "Provide guidance about relevant government schemes, grants and funding opportunities.",
  },
  {
    photo: photos.factory,
    title: "Industry Connections",
    desc: "Help MSMEs connect with industry experts, partners and potential collaborators.",
  },
  {
    photo: photos.resources,
    title: "IP & Compliance Guidance",
    desc: "Provide guidance related to intellectual property and relevant business compliance.",
  },
];

const MsmeHi = () => {
  const navigate = useNavigate();

  const handleExploreClick = () => {
    const section = document.getElementById("support-cards");
    if (section) {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="relative min-h-screen">
      <CampusBackdrop />
      <Navbar />

      {/* Hero */}
      <header className="px-4 pb-10 pt-36 sm:px-6">
        <Reveal className="mx-auto max-w-3xl text-center">
          <p className="mx-auto inline-flex w-fit items-center gap-2 rounded-full border border-primary/20 bg-white/85 px-3.5 py-1.5 text-sm font-semibold text-primary shadow-sm backdrop-blur">
            <Landmark size={15} /> MSME Host Institute
          </p>
          <h1 className="mt-6 text-5xl font-extrabold text-ink md:text-7xl">MSME – HI</h1>
          <p className="mt-6 text-lg font-medium leading-relaxed text-slate-700 md:text-xl">
            Connect your MSME with CMRIT Makerspace and access technical expertise, mentorship, infrastructure, student
            talent and incubation support.
          </p>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              onClick={() => navigate("/msme/connect")}
              className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-8 py-3.5 font-bold text-white shadow-lg shadow-primary/25 transition-all hover:-translate-y-0.5 hover:bg-primary/90 sm:w-auto"
            >
              Connect Your MSME
              <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
            </button>
            <button
              onClick={handleExploreClick}
              className="w-full rounded-full border border-slate-200 bg-white/90 px-8 py-3.5 font-bold text-ink shadow-sm backdrop-blur transition-all hover:-translate-y-0.5 hover:border-primary/40 sm:w-auto"
            >
              Explore Support
            </button>
          </div>
        </Reveal>
      </header>

      {/* What we help with */}
      <Panel id="support-cards">
        <SectionHeading
          align="center"
          eyebrow="Support"
          title="How CMRIT Can Help MSMEs"
          description="Leverage our state-of-the-art Makerspace laboratory and experienced incubation team."
        />
        <Stagger className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {supportCategories.map((item) => {
            return (
              <StaggerItem key={item.title}>
                <div className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift">
                  <div className="h-32 overflow-hidden bg-slate-100">
                    <img
                      src={item.photo}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                  </div>
                  <div className="space-y-1.5 p-5">
                    <h3 className="text-lg font-bold leading-snug text-ink">{item.title}</h3>
                    <p className="text-sm leading-relaxed text-slate-700">{item.desc}</p>
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </Stagger>
      </Panel>

      {/* How it works */}
      <Panel>
        <SectionHeading align="center" eyebrow="The process" title="How it works" />
        <Stagger className="relative mx-auto mt-14 grid max-w-5xl grid-cols-1 gap-8 md:grid-cols-4 md:gap-5">
          <div className="pointer-events-none absolute left-0 right-0 top-6 hidden h-px bg-primary/20 md:block" />
          {[
            ["Tell us about your business", "Fill in a short form with your Udyam details. No account needed."],
            ["We get in touch", "The incubation team reviews it and talks to you about your needs."],
            ["You're onboarded", "We email you an invitation to set up your business account."],
            ["Get support", "Request lab access, experts or interns and track everything in your dashboard."],
          ].map(([title, text], i) => (
            <StaggerItem key={title} className="relative">
              <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary font-display text-lg font-bold text-white shadow-md ring-4 ring-white">
                {i + 1}
              </span>
              <p className="mt-5 font-display text-lg font-bold text-ink">{title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{text}</p>
            </StaggerItem>
          ))}
        </Stagger>
      </Panel>

      {/* Already registered */}
      <Panel tint>
        <div className="flex flex-col items-center justify-between gap-8 md:flex-row">
          <div className="max-w-xl space-y-3 text-center md:text-left">
            <h2 className="text-2xl font-extrabold text-ink md:text-3xl">Already registered as an MSME?</h2>
            <p className="leading-relaxed text-slate-600">
              Connect your existing Udyam/MSME registration with CMRIT Makerspace to access support and track assistance
              provided by the institution.
            </p>
          </div>
          <div className="flex w-full flex-col items-center gap-3 md:w-auto">
            <button
              onClick={() => navigate("/msme/connect")}
              className="group inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-8 py-3.5 font-bold text-white shadow-md shadow-primary/20 transition-colors hover:bg-primary/90 md:w-auto"
            >
              Connect Your MSME
              <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
            </button>
            <button
              onClick={() => navigate("/business")}
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Already a partner? Open your business dashboard
            </button>
          </div>
        </div>
      </Panel>

      <div className="h-8" />
      <Footer />
    </div>
  );
};

export default MsmeHi;
