import type { AdminResourcesQuery, ResourceInput, ResourceView } from "@makershub/shared";
import { apiRequest, toQueryString } from "@/lib/http";

type Raw = ResourceView & { _id?: string };
// The API returns stored documents (with _id); the pages use `id`.
const toView = (raw: Raw): ResourceView => ({ ...raw, id: raw.id ?? raw._id ?? "" });

const send = (path: string, method: string, body?: unknown) =>
  apiRequest(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) });

export const resourcesAPI = {
  list: async (params: { search?: string; category?: string }): Promise<ResourceView[]> =>
    ((await apiRequest(`/resources?${toQueryString(params)}`)).resources as Raw[]).map(toView),
  get: async (id: string): Promise<ResourceView> => toView((await apiRequest(`/resources/${id}`)).resource),
  trackView: (id: string) => send(`/resources/${id}/view`, "POST"),
  trackDownload: (id: string) => send(`/resources/${id}/download`, "POST"),

  // Admin
  adminList: async (query: Partial<AdminResourcesQuery>) => {
    const res = await apiRequest(
      `/resources/admin?${toQueryString(Object.fromEntries(Object.entries(query).map(([k, v]) => [k, v?.toString()])))}`,
    );
    return {
      resources: (res.resources as Raw[]).map(toView),
      total: res.total as number,
      pageSize: res.pageSize as number,
      statusCounts: res.statusCounts as Record<string, number>,
    };
  },
  create: async (input: ResourceInput) => toView((await send("/resources", "POST", input)).resource),
  update: async (id: string, input: ResourceInput) => toView((await send(`/resources/${id}`, "PUT", input)).resource),
  remove: (id: string) => send(`/resources/${id}`, "DELETE"),
};
