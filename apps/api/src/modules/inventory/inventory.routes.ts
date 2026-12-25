import { createInventorySchema, updateInventorySchema } from "@makershub/shared";
import { Router } from "express";
import { authenticate, requireAdmin, requireStudentOrMsme } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import * as inventory from "./inventory.controller.js";

export const inventoryRouter = Router();

inventoryRouter.get("/", inventory.list);
inventoryRouter.get("/category/:category", inventory.listByCategory);
inventoryRouter.post("/", authenticate, requireAdmin, validateBody(createInventorySchema), inventory.create);
inventoryRouter.put("/:id", authenticate, requireAdmin, validateBody(updateInventorySchema), inventory.update);
inventoryRouter.delete("/:id", authenticate, requireAdmin, inventory.remove);
inventoryRouter.post("/:id/book", authenticate, requireStudentOrMsme, inventory.book);
