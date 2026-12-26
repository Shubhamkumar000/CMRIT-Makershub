import type {
  DecideRecommendationInput,
  RecommendationStatus,
  RecommendationView,
  RepairEstimateView,
  RepairEstimatesInput,
} from "@makershub/shared";
import { apiRequest, toQueryString } from "@/lib/http";

export type RecommendationList = {
  recommendations: RecommendationView[];
  statusCounts: Partial<Record<RecommendationStatus, number>>;
};

export const recommendationsAPI = {
  list: (params: { status?: RecommendationStatus | "open"; ticketId?: string }): Promise<RecommendationList> =>
    apiRequest(`/recommendations?${toQueryString(params)}`),
  get: (id: string): Promise<{ recommendation: RecommendationView }> => apiRequest(`/recommendations/${id}`),
  refresh: (id: string): Promise<{ recommendation: RecommendationView }> =>
    apiRequest(`/recommendations/${id}/refresh`, { method: "POST" }),
  decide: (id: string, input: Partial<DecideRecommendationInput>): Promise<{ recommendation: RecommendationView }> =>
    apiRequest(`/recommendations/${id}/decide`, { method: "POST", body: JSON.stringify(input) }),
  estimates: (): Promise<{ estimates: RepairEstimateView[] }> => apiRequest("/recommendations/estimates"),
  saveEstimates: (input: RepairEstimatesInput): Promise<{ estimates: RepairEstimateView[] }> =>
    apiRequest("/recommendations/estimates", { method: "PUT", body: JSON.stringify(input) }),
};
