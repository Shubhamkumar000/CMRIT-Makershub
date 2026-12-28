import type { CatalogItem, CreateItemInput, OverbookedSlot, UpdateItemInput } from "@makershub/shared";
import { apiRequest, toQueryString } from "@/lib/http";

export type ItemFilters = {
  bookable?: boolean;
  reportable?: boolean;
  kind?: "room" | "equipment";
  includeArchived?: boolean;
  q?: string;
};

const asQuery = (filters: ItemFilters) =>
  toQueryString(Object.fromEntries(Object.entries(filters).map(([key, value]) => [key, value?.toString()])));

export const inventoryAPI = {
  list: (filters: ItemFilters = {}): Promise<{ items: CatalogItem[] }> => apiRequest(`/inventory?${asQuery(filters)}`),
  get: (id: string): Promise<{ item: CatalogItem }> => apiRequest(`/inventory/${id}`),
  categories: (): Promise<{ categories: string[] }> => apiRequest("/inventory/categories"),
  create: (input: Partial<CreateItemInput>): Promise<{ item: CatalogItem }> =>
    apiRequest("/inventory", { method: "POST", body: JSON.stringify(input) }),
  update: (id: string, input: UpdateItemInput): Promise<{ item: CatalogItem; overbookedSlots: OverbookedSlot[] }> =>
    apiRequest(`/inventory/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  remove: (id: string): Promise<{ message: string }> => apiRequest(`/inventory/${id}`, { method: "DELETE" }),
};
