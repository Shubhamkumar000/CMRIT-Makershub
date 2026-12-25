import type { Request, Response } from "express";
import * as inventoryService from "./inventory.service.js";

type IdParams = { id: string };

export async function list(_req: Request, res: Response) {
  res.json({ inventory: await inventoryService.listInventory() });
}

export async function listByCategory(req: Request<{ category: string }>, res: Response) {
  res.json({ inventory: await inventoryService.listInventoryByCategory(req.params.category) });
}

export async function create(req: Request, res: Response) {
  const inventory = await inventoryService.addInventoryItem(req.body);
  res.status(201).json({ message: "Inventory item added successfully", inventory });
}

export async function update(req: Request<IdParams>, res: Response) {
  const inventory = await inventoryService.updateInventoryItem(req.params.id, req.body);
  res.json({ message: "Inventory item updated successfully", inventory });
}

export async function remove(req: Request<IdParams>, res: Response) {
  await inventoryService.deleteInventoryItem(req.params.id);
  res.json({ message: "Inventory item deleted successfully" });
}

export async function book(req: Request<IdParams>, res: Response) {
  const item = await inventoryService.reserveUnit(req.params.id);
  res.json({ message: "Equipment booked successfully", available: item.available });
}
