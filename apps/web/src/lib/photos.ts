// Real photographs used where something has no picture of its own (a machine without a photo, an event without a
// poster, the home page cards). Campus photos are CMRIT's own; the others are free stock photos (Unsplash License),
// listed in src/assets/stock/SOURCES.md.
import campusLounge from "@/assets/cmrit1.jpeg";
import campusCollab from "@/assets/cmrit2.jpeg";
import campusLab from "@/assets/cmrit3.jpeg";
import campusSeminar from "@/assets/cmrit4.jpeg";
import arduino from "@/assets/stock/arduino.jpg";
import business from "@/assets/stock/business.jpg";
import cnc from "@/assets/stock/cnc.jpg";
import computers from "@/assets/stock/computers.jpg";
import coworkers from "@/assets/stock/coworkers.jpg";
import electronics from "@/assets/stock/electronics.jpg";
import factory from "@/assets/stock/factory.jpg";
import mentoring from "@/assets/stock/mentoring.jpg";
import printing3d from "@/assets/stock/printing-3d.jpg";
import resources from "@/assets/stock/resources.jpg";
import soldering from "@/assets/stock/soldering.jpg";
import startupTeam from "@/assets/stock/startup-team.jpg";

export const photos = {
  campusLounge,
  campusCollab,
  campusLab,
  campusSeminar,
  arduino,
  business,
  cnc,
  computers,
  coworkers,
  electronics,
  factory,
  mentoring,
  printing3d,
  resources,
  soldering,
  startupTeam,
};

// A fitting photo for an equipment category or item name. Categories are typed by the admin, so match loosely.
const CATEGORY_PHOTOS: Array<[RegExp, string]> = [
  [/print/i, printing3d],
  [/laser|cut|engrav/i, campusLab],
  [/cnc|mill|lathe/i, cnc],
  [/oscillo|arduino|sensor|iot/i, arduino],
  [/solder|pcb/i, soldering],
  [/electr/i, electronics],
  [/comput|\bpc\b|workstation|design|cad/i, computers],
  [/seminar|auditorium|hall/i, campusSeminar],
  [/meeting|board|room|cabin|space/i, campusLounge],
];

export const categoryPhoto = (...texts: string[]): string => {
  const text = texts.join(" ");
  return CATEGORY_PHOTOS.find(([pattern]) => pattern.test(text))?.[1] ?? campusLab;
};

// A campus photo for an event without a poster, by kind of event.
export const eventPhoto = (type?: string): string => {
  if (/hackathon|competition|bootcamp/i.test(type ?? "")) return campusCollab;
  if (/workshop/i.test(type ?? "")) return campusLab;
  if (/meetup/i.test(type ?? "")) return campusLounge;
  return campusSeminar;
};

// A photo for a resource without a thumbnail, by its category.
export const resourcePhoto = (category?: string): string =>
  /makerspace/i.test(category ?? "") ? campusLab : /learning/i.test(category ?? "") ? mentoring : resources;
