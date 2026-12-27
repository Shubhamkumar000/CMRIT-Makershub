import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Landmark,
  Microscope,
  Laptop,
  GraduationCap,
  Users,
  CircleDollarSign,
  Share2,
  Scale,
} from "lucide-react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Reveal, SectionHeading, Stagger, StaggerItem } from "@/components/motion";

const supportCategories = [
  {
    icon: Microscope,
    title: "Product Prototyping",
    desc: "Access labs, equipment and technical expertise for developing and testing prototypes.",
  },
  {
    icon: Laptop,
    title: "Technology Support",
    desc: "Get assistance with software development, AI/ML, IoT and other technical requirements.",
  },
  {
    icon: GraduationCap,
    title: "Student Talent",
    desc: "Connect MSMEs with CMRIT students for internships, projects and technical assistance.",
  },
  {
    icon: Users,
    title: "Mentorship",
    desc: "Connect entrepreneurs with faculty and industry mentors.",
  },
  {
    icon: CircleDollarSign,
    title: "Funding & Government Schemes",
    desc: "Provide guidance about relevant government schemes, grants and funding opportunities.",
  },
  {
    icon: Share2,
    title: "Industry Connections",
    desc: "Help MSMEs connect with industry experts, partners and potential collaborators.",
  },
  {
    icon: Scale,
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
    <div className="relative min-h-screen bg-white">
      <Navbar />

      {/* Hero */}
      <header className="relative isolate overflow-hidden bg-ink pb-24 pt-40 text-white">
        <div className="bg-grid pointer-events-none absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        <div className="pointer-events-none absolute -left-24 top-16 -z-10 h-96 w-96 animate-float-slow rounded-full bg-cyan-500/25 blur-[110px]" />
        <div className="pointer-events-none absolute -right-24 bottom-0 -z-10 h-80 w-80 animate-float-slower rounded-full bg-lime-400/15 blur-[110px]" />
        <Reveal className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <p className="glass mx-auto inline-flex w-fit items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold text-cyan-200">
            <Landmark size={15} /> MSME Host Institute
          </p>
          <h1 className="mt-6 text-5xl font-extrabold md:text-7xl">
            MSME <span className="text-gradient">– HI</span>
          </h1>
          <p className="mt-6 text-lg leading-relaxed text-slate-300 md:text-xl">
            Connect your MSME with CMRIT Makerspace and access technical expertise, mentorship, infrastructure, student
            talent and incubation support.
          </p>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              onClick={() => navigate("/msme/connect")}
              className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-cyan-500 to-cyan-400 px-8 py-3.5 font-bold text-ink shadow-[0_10px_40px_-10px_rgb(34_211_238/0.7)] transition-transform hover:-translate-y-0.5 sm:w-auto"
            >
              Connect Your MSME
              <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
            </button>
            <button
              onClick={handleExploreClick}
              className="glass w-full rounded-full px-8 py-3.5 font-bold text-white transition-colors hover:bg-white/20 sm:w-auto"
            >
              Explore Support
            </button>
          </div>
        </Reveal>
      </header>

      {/* What we help with */}
      <section id="support-cards" className="scroll-mt-20 bg-slate-50 py-24">
        <div className="mx-auto max-w-[1400px] px-5 sm:px-8 lg:px-12">
          <SectionHeading
            align="center"
            eyebrow="Support"
            title="How CMRIT Can Help MSMEs"
            description="Leverage our state-of-the-art Makerspace laboratory and experienced incubation team."
          />
          <Stagger className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {supportCategories.map((item) => {
              const Icon = item.icon;
              return (
                <StaggerItem key={item.title}>
                  <div className="group flex h-full flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift">
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-primary text-white shadow-glow transition-transform duration-300 group-hover:scale-110">
                      <Icon size={22} />
                    </span>
                    <div className="space-y-1.5">
                      <h3 className="text-lg font-bold leading-snug text-slate-900">{item.title}</h3>
                      <p className="text-sm leading-relaxed text-slate-600">{item.desc}</p>
                    </div>
                  </div>
                </StaggerItem>
              );
            })}
          </Stagger>
        </div>
      </section>

      {/* How it works */}
      <section className="bg-white py-24">
        <div className="mx-auto max-w-[1100px] px-5 sm:px-8">
          <SectionHeading align="center" eyebrow="The process" title="How it works" />
          <Stagger className="relative mt-14 grid grid-cols-1 gap-5 md:grid-cols-4">
            <div className="pointer-events-none absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent md:block" />
            {[
              ["Tell us about your business", "Fill in a short form with your Udyam details. No account needed."],
              ["We get in touch", "The incubation team reviews it and talks to you about your needs."],
              ["You're onboarded", "We email you an invitation to set up your business account."],
              ["Get support", "Request lab access, experts or interns and track everything in your dashboard."],
            ].map(([title, text], i) => (
              <StaggerItem key={title} className="relative">
                <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl bg-ink font-display text-lg font-bold text-white shadow-lift ring-4 ring-white">
                  {i + 1}
                </span>
                <p className="mt-5 font-display text-lg font-bold text-slate-900">{title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{text}</p>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      {/* Already registered */}
      <section className="bg-white px-5 pb-24 sm:px-8">
        <Reveal className="relative mx-auto flex max-w-[1100px] flex-col items-center justify-between gap-8 overflow-hidden rounded-[2rem] bg-ink p-8 text-white md:flex-row md:p-12">
          <div className="bg-grid pointer-events-none absolute inset-0 opacity-70 [mask-image:radial-gradient(ellipse_at_left,black,transparent_70%)]" />
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-cyan-500/25 blur-3xl" />
          <div className="relative max-w-xl space-y-3 text-center md:text-left">
            <h2 className="text-2xl font-extrabold md:text-3xl">Already registered as an MSME?</h2>
            <p className="leading-relaxed text-slate-300">
              Connect your existing Udyam/MSME registration with CMRIT Makerspace to access support and track assistance
              provided by the institution.
            </p>
          </div>
          <div className="relative flex w-full flex-col items-center gap-3 md:w-auto">
            <button
              onClick={() => navigate("/msme/connect")}
              className="group inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-full bg-white px-8 py-3.5 font-bold text-ink transition-colors hover:bg-cyan-50 md:w-auto"
            >
              Connect Your MSME
              <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
            </button>
            <button
              onClick={() => navigate("/business")}
              className="text-sm font-medium text-cyan-200 underline-offset-4 hover:underline"
            >
              Already a partner? Open your business dashboard
            </button>
          </div>
        </Reveal>
      </section>

      <Footer />
    </div>
  );
};

export default MsmeHi;
