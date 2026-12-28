import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// A page section: a light frosted panel floating over the campus photo, with breathing room around it.
export function Panel({
  id,
  children,
  className,
  tint = false,
  compact = false,
}: {
  id?: string;
  children: ReactNode;
  className?: string;
  // A soft CMRIT-blue wash instead of white, for the call-to-action.
  tint?: boolean;
  // Less padding, for denser sections.
  compact?: boolean;
}) {
  return (
    <section id={id} className="relative scroll-mt-24 px-3 py-7 sm:px-5 lg:px-8 lg:py-10">
      <div
        className={cn(
          "mx-auto max-w-[1400px] rounded-[1.75rem] border border-white/70 p-6 shadow-soft backdrop-blur-md",
          compact ? "sm:p-8 lg:p-10" : "sm:p-10 lg:p-14",
          tint ? "bg-[hsl(207_70%_96%/0.97)]" : "bg-white/95",
          className,
        )}
      >
        {children}
      </div>
    </section>
  );
}
