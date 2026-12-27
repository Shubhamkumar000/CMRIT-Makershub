import { ArrowUp, Mail, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import cmritLogo from "@/assets/cmrit-logo.png";

const columns = [
  {
    title: "Explore",
    links: [
      { label: "About", to: "/#about" },
      { label: "What we offer", to: "/#services" },
      { label: "Events", to: "/#events" },
      { label: "Our startups", to: "/startups" },
    ],
  },
  {
    title: "Get started",
    links: [
      { label: "Apply for incubation", to: "/apply" },
      { label: "Book a slot", to: "/book" },
      { label: "Report an issue", to: "/report" },
      { label: "Resources", to: "/resources" },
      { label: "MSME - HI", to: "/msme-hi" },
    ],
  },
];

const Footer = () => (
  <footer id="contact" className="relative overflow-hidden bg-ink text-slate-300">
    <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent" />
    <div className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[40rem] -translate-x-1/2 rounded-full bg-cyan-500/10 blur-[120px]" />
    <div className="relative mx-auto grid max-w-[1400px] gap-12 px-5 pb-12 pt-20 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr_1.2fr] lg:px-12">
      <div>
        <Link to="/" className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white">
            <img src={cmritLogo} alt="" className="h-9 w-9 object-contain" />
          </span>
          <span className="leading-tight">
            <span className="block font-display text-lg font-extrabold text-white">CMRIT</span>
            <span className="block text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">
              Incubation Center
            </span>
          </span>
        </Link>
        <p className="mt-5 max-w-xs text-sm leading-relaxed text-slate-400">
          Empowering students, faculty and founders to innovate, build and prototype solutions for real-world
          challenges.
        </p>
      </div>

      {columns.map((column) => (
        <div key={column.title}>
          <h4 className="text-xs font-bold uppercase tracking-[0.18em] text-white">{column.title}</h4>
          <ul className="mt-5 space-y-3">
            {column.links.map((link) => (
              <li key={link.label}>
                <Link
                  to={link.to}
                  className="group inline-flex items-center text-sm text-slate-400 transition-colors hover:text-white"
                >
                  <span className="h-px w-0 bg-cyan-300 transition-all duration-300 group-hover:mr-2 group-hover:w-3" />
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <div>
        <h4 className="text-xs font-bold uppercase tracking-[0.18em] text-white">Contact</h4>
        <ul className="mt-5 space-y-4 text-sm">
          <li className="flex items-start gap-3">
            <MapPin size={18} className="mt-0.5 shrink-0 text-cyan-300" />
            <span>CMRIT Campus, Bangalore</span>
          </li>
          <li className="flex items-start gap-3">
            <Mail size={18} className="mt-0.5 shrink-0 text-cyan-300" />
            <a href="mailto:makerspace@cmrit.ac.in" className="transition-colors hover:text-white">
              makerspace@cmrit.ac.in
            </a>
          </li>
        </ul>
      </div>
    </div>

    <div className="relative border-t border-white/10">
      <div className="mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-4 px-5 py-6 text-xs text-slate-500 sm:flex-row sm:px-8 lg:px-12">
        <p>© {new Date().getFullYear()} CMRIT Makerspace. All rights reserved.</p>
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="group inline-flex items-center gap-2 font-semibold text-slate-400 transition-colors hover:text-white"
        >
          Back to top
          <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 transition-transform group-hover:-translate-y-0.5">
            <ArrowUp size={14} />
          </span>
        </button>
      </div>
    </div>
  </footer>
);

export default Footer;
