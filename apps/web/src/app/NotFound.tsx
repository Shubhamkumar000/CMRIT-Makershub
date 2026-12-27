import { ArrowLeft, Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { CampusBackdrop } from "@/components/layout/CampusBackdrop";

const NotFound = () => (
  <div className="relative flex min-h-screen items-center justify-center px-4">
    <CampusBackdrop />
    <div className="frost w-full max-w-lg rounded-[1.75rem] p-10 text-center shadow-lift">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Compass size={26} />
      </span>
      <p className="mt-6 font-display text-7xl font-extrabold leading-none text-primary sm:text-8xl">404</p>
      <h1 className="mt-4 text-2xl font-bold text-ink sm:text-3xl">This page doesn't exist</h1>
      <p className="mt-2 text-slate-600">The link may be old or mistyped.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-bold text-white shadow-md shadow-primary/20 transition-colors hover:bg-primary/90"
        >
          <ArrowLeft size={16} /> Go to the home page
        </Link>
        <Link
          to="/dashboard"
          className="inline-flex items-center rounded-full border border-slate-200 bg-white px-6 py-3 text-sm font-bold text-ink transition-colors hover:border-primary/40"
        >
          My dashboard
        </Link>
      </div>
    </div>
  </div>
);

export default NotFound;
