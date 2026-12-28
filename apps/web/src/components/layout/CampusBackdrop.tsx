import campusBg from "@/assets/campus-bg.jpg";

// The campus photo fixed behind the page; content scrolls over it on light, frosted panels.
export function CampusBackdrop() {
  return (
    <div className="fixed inset-0 -z-10" aria-hidden>
      <img src={campusBg} alt="" className="h-full w-full object-cover" />
      <div className="absolute inset-0 bg-[hsl(210_40%_97%/0.5)] backdrop-blur-[2px]" />
    </div>
  );
}
