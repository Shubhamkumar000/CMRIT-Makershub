import { APPLICATION_FORMS, type ApplicationTrack } from "@makershub/shared";
import { ArrowRight, CalendarCheck, FileSearch, Lightbulb, Rocket, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import Navbar from "@/components/layout/Navbar";

const TRACKS: { track: ApplicationTrack; icon: typeof Rocket; points: string[]; accent: string }[] = [
  {
    track: "startup",
    icon: Rocket,
    accent: "from-sky-500 to-cyan-500",
    points: ["You have a prototype, an MVP or a live product", "About 15 minutes", "Pitch deck and screenshots help"],
  },
  {
    track: "idea",
    icon: Lightbulb,
    accent: "from-amber-500 to-orange-500",
    points: ["You have an idea but nothing built yet", "About 8 minutes", "We help you validate it and find a team"],
  },
];

// Where applying starts: choose "I have a startup" or "I have an idea".
export default function ApplyChooserPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/10 via-background to-background">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 pb-20 pt-28 sm:pt-32">
        <div className="text-center">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary">
            <Sparkles size={14} /> CMRIT Incubation Centre
          </p>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">Build it with us</h1>
          <p className="mx-auto mt-3 max-w-2xl text-muted-foreground sm:text-lg">
            Incubated startups get lab access, mentors from CMRIT, regular check-ins and a place on our startup feed.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2">
          {TRACKS.map(({ track, icon: Icon, points, accent }) => (
            <Link
              key={track}
              to={`/apply/${track}`}
              className="group relative overflow-hidden rounded-3xl border bg-card p-7 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-xl"
            >
              <div className={`inline-flex rounded-2xl bg-gradient-to-br ${accent} p-3 text-white shadow-lg`}>
                <Icon size={28} />
              </div>
              <h2 className="mt-5 text-2xl font-bold">{APPLICATION_FORMS[track].title}</h2>
              <p className="mt-1 text-muted-foreground">{APPLICATION_FORMS[track].intro}</p>
              <ul className="mt-5 space-y-2 text-sm">
                {points.map((point) => (
                  <li key={point} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    {point}
                  </li>
                ))}
              </ul>
              <span className="mt-6 inline-flex items-center gap-1.5 font-semibold text-primary">
                Start application <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          ))}
        </div>

        <div className="mt-14 grid grid-cols-1 gap-6 text-center sm:grid-cols-3">
          {[
            { icon: FileSearch, title: "We review", text: "The incubation team reads every application." },
            { icon: CalendarCheck, title: "We meet", text: "Promising teams are invited to a meeting." },
            { icon: Rocket, title: "You build", text: "Incubated startups get a dashboard, mentors and the lab." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title}>
              <Icon className="mx-auto text-primary" size={28} />
              <h3 className="mt-2 font-bold">{title}</h3>
              <p className="text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
        <p className="mt-10 text-center text-sm text-muted-foreground">
          You'll need to log in so you can track your application.
        </p>
      </main>
    </div>
  );
}
