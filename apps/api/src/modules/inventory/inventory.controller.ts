import type { ItemListQuery } from "@makershub/shared";
import type { Request, Response } from "express";
import { isAdmin } from "../users/user.model.js";
import * as inventoryService from "./inventory.service.js";

type IdParams = { id: string };

const viewerIsAdmin = (req: Request) => Boolean(req.user && isAdmin(req.user));

export async function list(req: Request, res: Response) {
  const items = await inventoryService.listItems(req.query as unknown as ItemListQuery, { admin: viewerIsAdmin(req) });
  res.json({ items });
}

export async function categories(_req: Request, res: Response) {
  res.json({ categories: await inventoryService.listCategories() });
}

export async function get(req: Request<IdParams>, res: Response) {
  const item = await inventoryService.getItem(req.params.id, { admin: viewerIsAdmin(req) });
  res.json({ item: await inventoryService.toCatalogItem(item) });
}

export async function create(req: Request, res: Response) {
  const item = await inventoryService.createItem(req.body);
  res.status(201).json({ message: "Item added", item });
}

export async function update(req: Request<IdParams>, res: Response) {
  const { item, overbookedSlots } = await inventoryService.updateItem(req.params.id, req.body);
  res.json({ message: "Item updated", item, overbookedSlots });
}

export async function remove(req: Request<IdParams>, res: Response) {
  await inventoryService.deleteItem(req.params.id);
  res.json({ message: "Item deleted" });
}
