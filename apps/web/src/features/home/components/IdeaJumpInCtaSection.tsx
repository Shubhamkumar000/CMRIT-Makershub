import { useNavigate } from "react-router-dom";

const IdeaJumpInCtaSection = () => {
  const navigate = useNavigate();

  return (
    <section id="jump-in" className="relative py-24">
      <div className="mx-auto w-full max-w-[1500px] px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-border/50 bg-card/80 p-6 text-center shadow-2xl backdrop-blur-md md:p-10">
          <h2 className="text-3xl font-bold text-foreground md:text-4xl">Ready to build something? JUMP IN 🚀</h2>
          <p className="mt-3 text-sm text-muted-foreground md:text-base">
            Tell us where you are in your journey so we can understand how CMRIT Makerspace can support you.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/apply/startup")}
              className="rounded-full bg-primary px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition hover:opacity-95"
            >
              I Have a Startup
            </button>
            <button
              type="button"
              onClick={() => navigate("/apply/idea")}
              className="rounded-full border border-border bg-white px-6 py-3 text-sm font-bold text-foreground transition hover:border-primary/40"
            >
              I Have an Idea
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default IdeaJumpInCtaSection;
