import { useNavigate } from "react-router-dom";
import { ArrowRight, Microscope, Laptop, GraduationCap, Users, CircleDollarSign, Share2, Scale } from "lucide-react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import campusBg from "@/assets/campus-bg.jpg";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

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
    <div className="relative min-h-screen pt-[74px]">
      {/* Background Image Banner */}
      <div className="fixed inset-0 -z-10">
        <img src={campusBg} alt="" className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-background/70 backdrop-blur-[3px]" />
      </div>

      <Navbar />

      {/* Hero Section */}
      <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24 text-center">
        <div className="max-w-3xl mx-auto space-y-6">
          <Badge className="bg-primary/20 text-primary border border-primary/30 text-sm px-3 py-1 font-semibold rounded-full mx-auto w-fit block">
            MSME Host Institute
          </Badge>
          <h1 className="text-4xl md:text-6xl font-extrabold text-foreground tracking-tight">MSME – HI</h1>
          <p className="text-lg md:text-xl text-muted-foreground font-medium leading-relaxed">
            Connect your MSME with CMRIT Makerspace and access technical expertise, mentorship, infrastructure, student
            talent and incubation support.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
            <Button
              onClick={() => navigate("/msme/connect")}
              size="lg"
              className="w-full sm:w-auto px-8 py-6 text-base font-semibold rounded-xl gap-2 shadow-lg shadow-primary/20"
            >
              Connect Your MSME <ArrowRight size={18} />
            </Button>
            <Button
              onClick={handleExploreClick}
              variant="outline"
              size="lg"
              className="w-full sm:w-auto px-8 py-6 text-base font-semibold rounded-xl border-border bg-card/50 hover:bg-card text-foreground"
            >
              Explore Support
            </Button>
          </div>
        </div>
      </div>

      {/* Helper Cards Section */}
      <div id="support-cards" className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-8 py-16 scroll-mt-20">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-2xl md:text-4xl font-bold text-foreground">How CMRIT Can Help MSMEs</h2>
          <p className="text-muted-foreground mt-2 text-sm md:text-base">
            Leverage our state-of-the-art Makerspace laboratory and experienced incubation team.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {supportCategories.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="bg-card/70 border border-border shadow-md rounded-2xl p-6 flex flex-col items-start gap-4 hover:shadow-xl hover:bg-card hover:-translate-y-1 transition-all duration-300"
              >
                <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                  <Icon size={24} />
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-bold text-foreground text-lg leading-snug">{item.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Onboarding / Connect Registration Box */}
      <div className="max-w-[1000px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-primary/5 border border-primary/15 rounded-3xl p-8 md:p-12 flex flex-col md:flex-row items-center justify-between gap-8 shadow-inner">
          <div className="space-y-3 max-w-xl text-center md:text-left">
            <h2 className="text-2xl md:text-3xl font-extrabold text-foreground">Already registered as an MSME?</h2>
            <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
              Connect your existing Udyam/MSME registration with CMRIT Makerspace to access support and track assistance
              provided by the institution.
            </p>
          </div>
          <div className="flex w-full flex-col items-center gap-2 md:w-auto">
            <Button
              onClick={() => navigate("/msme/connect")}
              size="lg"
              className="w-full md:w-auto px-8 py-6 text-base font-semibold rounded-xl shadow-md gap-2 shrink-0"
            >
              Connect Your MSME <ArrowRight size={18} />
            </Button>
            <button onClick={() => navigate("/business")} className="text-sm font-medium text-primary hover:underline">
              Already a partner? Open your business dashboard
            </button>
          </div>
        </div>
      </div>

      {/* How it works */}
      <div className="mx-auto max-w-[1000px] px-4 pb-16 sm:px-6 lg:px-8">
        <h2 className="text-center text-2xl font-extrabold md:text-3xl">How it works</h2>
        <ol className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-4">
          {[
            ["Tell us about your business", "Fill in a short form with your Udyam details. No account needed."],
            ["We get in touch", "The incubation team reviews it and talks to you about your needs."],
            ["You're onboarded", "We email you an invitation to set up your business account."],
            ["Get support", "Request lab access, experts or interns and track everything in your dashboard."],
          ].map(([title, text], i) => (
            <li key={title} className="rounded-2xl border bg-card/90 p-5 shadow-sm backdrop-blur">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                {i + 1}
              </span>
              <p className="mt-3 font-bold">{title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </div>

      <Footer />
    </div>
  );
};

export default MsmeHi;
