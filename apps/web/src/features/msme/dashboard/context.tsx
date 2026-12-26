import type { BusinessView } from "@makershub/shared";
import { createContext, useContext } from "react";

export type BusinessContextValue = {
  business: BusinessView;
  side: "business" | "admin";
  sectionLink: (section: string) => string;
  refresh: () => void;
  setBusiness: (business: BusinessView) => void;
};

export const BusinessContext = createContext<BusinessContextValue | null>(null);

export function useBusiness() {
  const value = useContext(BusinessContext);
  if (!value) throw new Error("useBusiness must be used inside a business dashboard");
  return value;
}
