import { ArrowRight, Lightbulb, Rocket } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Reveal } from "@/components/motion";
import { Panel } from "@/components/layout/Panel";

const IdeaJumpInCtaSection = () => {
  const navigate = useNavigate();

  return (
    <Panel id="jump-in" tint>
      <Reveal className="text-center">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Ready to build something?</p>
        <h2 className="mx-auto mt-4 max-w-3xl text-4xl font-extrabold leading-[1.1] text-ink sm:text-5xl">
          Jump in. We'll help you build it.
        </h2>
        <p className="mx-auto mt-5 max-w-xl text-base text-slate-600 sm:text-lg">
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
                  ? "bg-primary text-white shadow-lg shadow-primary/25 hover:bg-primary/90"
                  : "border border-slate-200 bg-white text-ink shadow-sm hover:border-primary/40 hover:shadow-lift"
              }`}
            >
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${i === 0 ? "bg-white/15" : "bg-primary/10 text-primary"}`}
              >
                <Icon size={22} />
              </span>
              <span className="flex-1">
                <span className="block font-display text-lg font-bold">{label}</span>
                <span className={`text-sm ${i === 0 ? "text-white/80" : "text-slate-500"}`}>{hint}</span>
              </span>
              <ArrowRight size={20} className="shrink-0 transition-transform group-hover:translate-x-1" />
            </button>
          ))}
        </div>
      </Reveal>
    </Panel>
  );
};

export default IdeaJumpInCtaSection;
