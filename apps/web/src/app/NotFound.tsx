import { ArrowLeft, Compass } from "lucide-react";
import { Link } from "react-router-dom";

const NotFound = () => (
  <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ink px-4 text-white">
    <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
    <div className="pointer-events-none absolute left-1/2 top-1/3 h-96 w-96 -translate-x-1/2 animate-float-slow rounded-full bg-cyan-500/20 blur-[110px]" />
    <div className="relative text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-cyan-300 ring-1 ring-white/15">
        <Compass size={26} />
      </span>
      <p className="text-gradient mt-6 font-display text-8xl font-extrabold leading-none sm:text-9xl">404</p>
      <h1 className="mt-4 text-2xl font-bold sm:text-3xl">This page doesn't exist</h1>
      <p className="mt-2 text-slate-300">The link may be old or mistyped.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-ink transition-colors hover:bg-cyan-50"
        >
          <ArrowLeft size={16} /> Go to the home page
        </Link>
        <Link
          to="/dashboard"
          className="glass inline-flex items-center rounded-full px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-white/20"
        >
          My dashboard
        </Link>
      </div>
    </div>
  </div>
);

export default NotFound;
