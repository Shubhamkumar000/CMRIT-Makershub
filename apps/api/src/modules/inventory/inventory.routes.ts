import { createItemSchema, itemListQuerySchema, updateItemSchema } from "@makershub/shared";
import { Router } from "express";
import { authenticate, optionalAuthenticate, requireAdmin } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import * as inventory from "./inventory.controller.js";

export const inventoryRouter = Router();

// Public catalogue (the booking and report pages); the admin also sees archived items.
inventoryRouter.get("/", optionalAuthenticate, validateQuery(itemListQuerySchema), inventory.list);
inventoryRouter.get("/categories", authenticate, requireAdmin, inventory.categories);
inventoryRouter.get("/:id", optionalAuthenticate, inventory.get);
inventoryRouter.post("/", authenticate, requireAdmin, validateBody(createItemSchema), inventory.create);
inventoryRouter.patch("/:id", authenticate, requireAdmin, validateBody(updateItemSchema), inventory.update);
inventoryRouter.delete("/:id", authenticate, requireAdmin, inventory.remove);
