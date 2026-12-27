import { AnimatePresence, motion } from "motion/react";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/layout/Panel";
import { Reveal, SectionHeading } from "@/components/motion";
import inaugurationImage from "@/assets/vicepresident.jpg";

const AboutHighlightsSection = () => {
  const [more, setMore] = useState(false);

  return (
    <Panel id="about" compact>
      <div className="grid items-center gap-8 lg:grid-cols-[1fr_auto] lg:gap-14">
        <div>
          <SectionHeading
            eyebrow="About the centre"
            title={
              <>
                Nurturing the founders of <span className="text-primary">CMR Institute of Technology</span>
              </>
            }
          />
          <Reveal
            delay={0.1}
            className="mt-6 max-w-3xl space-y-4 text-[15px] leading-relaxed text-slate-600 sm:text-base"
          >
            <p>
              The CMRIT Incubation Center was inaugurated on 21st January 2026 by{" "}
              <strong className="font-semibold text-ink">
                Hon'ble Vice-President of India, Shri C. P Radhakrishnan
              </strong>
              , and{" "}
              <strong className="font-semibold text-ink">
                Hon'ble Governor of Karnataka, Shri Thaawarchand Gehlot
              </strong>
              , in the distinguished presence of{" "}
              <strong className="font-semibold text-ink">
                Dr. K. C. Ramamurthy, IPS (Retd.), Chairman, CMR Group of Institutions; Dr. Sabitha Ramamurthy,
                President, CMR Jnanadhara Trust and Chancellor, CMR University
              </strong>
              ; along with other eminent dignitaries, trustees, and institutional leaders.
            </p>
            <AnimatePresence initial={false}>
              {more && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.35 }}
                  className="space-y-4 overflow-hidden"
                >
                  <p>
                    The CMRIT Incubation Center at CMR Institute of Technology, Bengaluru, embodies the Institute's
                    commitment to nurturing and guiding young start-up ventures during their formative years. Recognized
                    as a Host Institute by the Ministry of Micro, Small and Medium Enterprises (MSME), Government of
                    India, the center consistently promotes society-oriented innovative start-ups - contributing to the
                    nation's goals of knowledge creation, wealth generation, skill development, and employment.
                  </p>
                  <p>
                    We encourage entrepreneurship among students, faculty, alumni, and external innovators alike,
                    offering a vibrant, collaborative, and resource-rich environment that supports ideation,
                    prototyping, commercialization, and scaling of ventures.
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
            <button
              onClick={() => setMore((value) => !value)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              aria-expanded={more}
            >
              {more ? "Show less" : "Read more about the centre"}
              <ChevronDown size={16} className={`transition-transform duration-300 ${more ? "rotate-180" : ""}`} />
            </button>
          </Reveal>
        </div>

        <Reveal delay={0.15} className="mx-auto">
          {/* The whole photo at its own (portrait) shape, sized to sit beside the text. */}
          <figure className="w-fit">
            <img
              src={inaugurationImage}
              alt="CMRIT Incubation Center inauguration"
              loading="lazy"
              className="h-[340px] w-auto rounded-2xl object-contain shadow-lift ring-1 ring-slate-900/5 sm:h-[400px]"
            />
            <figcaption className="mx-auto mt-3 max-w-[227px] text-center sm:max-w-[267px]">
              <span className="block text-[11px] font-bold uppercase tracking-[0.16em] text-primary">Inaugurated</span>
              <span className="block font-display text-sm font-bold leading-snug text-ink">
                21 January 2026, by the Hon'ble Vice-President of India
              </span>
            </figcaption>
          </figure>
        </Reveal>
      </div>

      <Reveal className="mx-auto mt-10 max-w-4xl border-t border-slate-200 pt-8 text-center">
        <p className="font-display text-lg font-semibold leading-snug text-ink sm:text-xl lg:text-2xl">
          Between 2019 and 2026, the CMRIT ecosystem has incubated <span className="text-primary">56 startups</span> -
          many DPIIT-recognized, MSME-registered, and building across healthcare, agriculture, sustainability, robotics,
          and education.
        </p>
      </Reveal>
    </Panel>
  );
};

export default AboutHighlightsSection;
