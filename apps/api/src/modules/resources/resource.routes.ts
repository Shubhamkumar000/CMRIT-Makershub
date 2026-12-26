import { adminResourcesQuerySchema, resourceSchema } from "@makershub/shared";
import { Router } from "express";
import { authenticate, optionalAuthenticate, requireAdmin } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import * as resources from "./resource.controller.js";

export const resourceRouter = Router();

resourceRouter.get("/", resources.listPublished);
resourceRouter.get("/admin", authenticate, requireAdmin, validateQuery(adminResourcesQuerySchema), resources.listAll);
resourceRouter.get("/:id", optionalAuthenticate, resources.getOne);
resourceRouter.post("/", authenticate, requireAdmin, validateBody(resourceSchema), resources.create);
resourceRouter.put("/:id", authenticate, requireAdmin, validateBody(resourceSchema), resources.update);
resourceRouter.delete("/:id", authenticate, requireAdmin, resources.remove);
resourceRouter.patch("/:id/status", authenticate, requireAdmin, resources.toggleStatus);
resourceRouter.patch("/:id/featured", authenticate, requireAdmin, resources.toggleFeatured);
resourceRouter.post("/:id/view", resources.trackView);
resourceRouter.post("/:id/download", resources.trackDownload);
