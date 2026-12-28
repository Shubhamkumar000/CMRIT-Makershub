import {
  adminRecommendationsQuerySchema,
  decideRecommendationSchema,
  repairEstimatesSchema,
  type AdminRecommendationsQuery,
} from "@makershub/shared";
import { Router, type Request } from "express";
import { authenticate, currentUser, requireAdmin } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import * as recommendations from "./recommendation.service.js";

// The recommendation engine, for the admin: decisions to make, the engine's advice, and repair-time estimates.
export const recommendationRouter = Router();
type Id = Request<{ id: string }>;

recommendationRouter.use(authenticate, requireAdmin);

recommendationRouter.get("/", validateQuery(adminRecommendationsQuerySchema), async (req, res) => {
  res.json(await recommendations.listRecommendations(req.query as unknown as AdminRecommendationsQuery));
});

recommendationRouter.get("/estimates", async (_req, res) => {
  res.json({ estimates: await recommendations.listEstimates() });
});
recommendationRouter.put("/estimates", validateBody(repairEstimatesSchema), async (req, res) => {
  res.json({
    message: "Repair estimates saved",
    estimates: await recommendations.saveEstimates(req.body, currentUser(req)),
  });
});

recommendationRouter.get("/:id", async (req: Id, res) => {
  res.json({ recommendation: await recommendations.getRecommendation(req.params.id) });
});
recommendationRouter.post("/:id/refresh", async (req: Id, res) => {
  res.json({ recommendation: await recommendations.refreshRecommendation(req.params.id) });
});
recommendationRouter.post("/:id/decide", validateBody(decideRecommendationSchema), async (req: Id, res) => {
  const recommendation = await recommendations.decideRecommendation(currentUser(req), req.params.id, req.body);
  res.json({ message: "Done", recommendation });
});
