import { ArrowRight, Lightbulb, Rocket } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Reveal } from "@/components/motion";

const IdeaJumpInCtaSection = () => {
  const navigate = useNavigate();

  return (
    <section id="jump-in" className="relative scroll-mt-20 bg-white px-5 py-24 sm:px-8 lg:px-12 lg:py-28">
      <Reveal className="relative mx-auto max-w-[1400px] overflow-hidden rounded-[2rem] bg-ink px-6 py-16 text-center text-white sm:px-12 lg:py-20">
        <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
        <div className="pointer-events-none absolute -left-20 -top-20 h-80 w-80 animate-float-slow rounded-full bg-cyan-500/30 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 animate-float-slower rounded-full bg-lime-400/20 blur-[100px]" />

        <div className="relative">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">Ready to build something?</p>
          <h2 className="mx-auto mt-4 max-w-3xl text-4xl font-extrabold leading-[1.08] sm:text-5xl lg:text-6xl">
            Jump in. <span className="text-gradient">We'll help you build it.</span>
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-base text-slate-300 sm:text-lg">
            Tell us where you are in your journey so we can understand how CMRIT Makerspace can support you.
          </p>

          <div className="mt-10 grid gap-4 sm:mx-auto sm:max-w-2xl sm:grid-cols-2">
            {[
              {
                label: "I have a startup",
                hint: "Already building? Apply for incubation.",
                to: "/apply/startup",
                icon: Rocket,
              },
              {
                label: "I have an idea",
                hint: "Early stage? Let's shape it together.",
                to: "/apply/idea",
                icon: Lightbulb,
              },
            ].map(({ label, hint, to, icon: Icon }, i) => (
              <button
                key={to}
                type="button"
                onClick={() => navigate(to)}
                className={`group flex items-center gap-4 rounded-2xl p-5 text-left transition-all duration-300 hover:-translate-y-1 ${
                  i === 0
                    ? "bg-gradient-to-r from-cyan-500 to-cyan-400 text-ink shadow-[0_10px_40px_-10px_rgb(34_211_238/0.6)]"
                    : "glass text-white hover:bg-white/15"
                }`}
              >
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${i === 0 ? "bg-ink/10" : "bg-white/10"}`}
                >
                  <Icon size={22} />
                </span>
                <span className="flex-1">
                  <span className="block font-display text-lg font-bold">{label}</span>
                  <span className={`text-sm ${i === 0 ? "text-ink/70" : "text-slate-300"}`}>{hint}</span>
                </span>
                <ArrowRight size={20} className="shrink-0 transition-transform group-hover:translate-x-1" />
              </button>
            ))}
          </div>
        </div>
      </Reveal>
    </section>
  );
};

export default IdeaJumpInCtaSection;
