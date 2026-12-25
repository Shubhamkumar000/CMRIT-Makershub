import { apiRequest } from "@/lib/http";

export const inventoryAPI = {
  getAll: () => apiRequest("/inventory"),

  getByCategory: (category: string) => apiRequest(`/inventory/category/${category}`),

  add: (itemData: any) =>
    apiRequest("/inventory", {
      method: "POST",
      body: JSON.stringify(itemData),
    }),

  update: (id: string, itemData: any) =>
    apiRequest(`/inventory/${id}`, {
      method: "PUT",
      body: JSON.stringify(itemData),
    }),

  delete: (id: string) =>
    apiRequest(`/inventory/${id}`, {
      method: "DELETE",
    }),

  book: (id: string) =>
    apiRequest(`/inventory/${id}/book`, {
      method: "POST",
    }),
};
