import { motion, useScroll, useTransform } from "motion/react";
import { Award, Landmark } from "lucide-react";
import { useRef } from "react";
import { Reveal, SectionHeading } from "@/components/motion";
import inaugurationImage from "@/assets/vicepresident.jpg";

const AboutHighlightsSection = () => {
  // The photo drifts a little slower than the page for a gentle sense of depth.
  const photo = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: photo, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["-6%", "6%"]);

  return (
    <section id="about" className="relative scroll-mt-20 overflow-hidden bg-white py-24 lg:py-32">
      <div className="bg-grid-dark pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_60%)]" />
      <div className="relative mx-auto grid max-w-[1400px] items-center gap-14 px-5 sm:px-8 lg:grid-cols-[1.15fr_1fr] lg:gap-20 lg:px-12">
        <div>
          <SectionHeading
            eyebrow="About the centre"
            title={
              <>
                Nurturing the founders of <span className="text-primary">CMR Institute of Technology</span>
              </>
            }
          />
          <Reveal delay={0.1} className="mt-8 space-y-5 text-[17px] leading-relaxed text-slate-600">
            <p>
              The CMRIT Incubation Center was inaugurated on 21st January 2026 by{" "}
              <strong className="font-semibold text-slate-900">
                Hon'ble Vice-President of India, Shri C. P Radhakrishnan
              </strong>
              , and{" "}
              <strong className="font-semibold text-slate-900">
                Hon'ble Governor of Karnataka, Shri Thaawarchand Gehlot
              </strong>
              , in the distinguished presence of{" "}
              <strong className="font-semibold text-slate-900">
                Dr. K. C. Ramamurthy, IPS (Retd.), Chairman, CMR Group of Institutions; Dr. Sabitha Ramamurthy,
                President, CMR Jnanadhara Trust and Chancellor, CMR University
              </strong>
              ; along with other eminent dignitaries, trustees, and institutional leaders.
            </p>
            <p>
              The CMRIT Incubation Center at CMR Institute of Technology, Bengaluru, embodies the Institute's commitment
              to nurturing and guiding young start-up ventures during their formative years. Recognized as a Host
              Institute by the Ministry of Micro, Small and Medium Enterprises (MSME), Government of India, the center
              consistently promotes society-oriented innovative start-ups - contributing to the nation's goals of
              knowledge creation, wealth generation, skill development, and employment.
            </p>
            <p>
              We encourage entrepreneurship among students, faculty, alumni, and external innovators alike, offering a
              vibrant, collaborative, and resource-rich environment that supports ideation, prototyping,
              commercialization, and scaling of ventures.
            </p>
          </Reveal>
        </div>

        <Reveal delay={0.15} className="relative">
          <div
            ref={photo}
            className="relative aspect-[4/5] overflow-hidden rounded-[2rem] shadow-lift ring-1 ring-slate-900/5"
          >
            <motion.img
              src={inaugurationImage}
              alt="CMRIT Incubation Center inauguration"
              style={{ y }}
              className="absolute inset-x-0 -top-[6%] h-[112%] w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
            <div className="absolute inset-x-5 bottom-5 rounded-2xl border border-white/20 bg-white/10 p-4 text-white backdrop-blur-xl">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-200">Inaugurated</p>
              <p className="mt-1 font-display text-lg font-bold leading-snug">
                21 January 2026, by the Hon'ble Vice-President of India
              </p>
            </div>
          </div>
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7, delay: 0.4 }}
            className="absolute -left-4 top-8 hidden items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 pr-5 shadow-lift backdrop-blur sm:flex lg:-left-10"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-primary text-white">
              <Landmark size={20} />
            </span>
            <span className="text-sm leading-tight">
              <span className="block font-bold text-slate-900">MSME Host Institute</span>
              <span className="text-slate-500">Government of India</span>
            </span>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7, delay: 0.55 }}
            className="absolute -right-3 top-1/2 hidden items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 pr-5 shadow-lift backdrop-blur sm:flex lg:-right-8"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-lime-400 to-lime-600 text-white">
              <Award size={20} />
            </span>
            <span className="text-sm leading-tight">
              <span className="block font-bold text-slate-900">56+ startups</span>
              <span className="text-slate-500">incubated since 2019</span>
            </span>
          </motion.div>
        </Reveal>
      </div>

      <Reveal className="relative mx-auto mt-20 max-w-5xl px-5 text-center sm:px-8">
        <p className="font-display text-2xl font-semibold leading-snug text-slate-800 sm:text-3xl lg:text-[2.1rem]">
          Between 2019 and 2026, the CMRIT ecosystem has incubated <span className="text-primary">56 startups</span> -
          many DPIIT-recognized, MSME-registered, and building across healthcare, agriculture, sustainability, robotics,
          and education.
        </p>
      </Reveal>
    </section>
  );
};

export default AboutHighlightsSection;
