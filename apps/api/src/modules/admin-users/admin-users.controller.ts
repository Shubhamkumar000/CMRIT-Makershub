import type { Request, Response } from "express";
import { toAuthUser } from "../users/user.dto.js";
import type { UserDocument } from "../users/user.model.js";
import * as adminUsers from "./admin-users.service.js";

type IdParams = { id: string };

const toAdminUser = (user: UserDocument) => ({
  ...toAuthUser(user),
  statusReason: user.statusReason || undefined,
  statusChangedAt: user.statusChangedAt?.toISOString(),
});

export async function list(req: Request, res: Response) {
  const { users, total, nextCursor } = await adminUsers.listUsers(req.query);
  res.json({ users: users.map(toAdminUser), total, nextCursor });
}

export async function getOne(req: Request<IdParams>, res: Response) {
  const { user, activity } = await adminUsers.getUser(req.params.id);
  res.json({ user: toAdminUser(user), activity });
}

export async function setStatus(req: Request<IdParams>, res: Response) {
  const user = await adminUsers.setUserStatus(req.params.id, req.body);
  res.json({
    message: user.status === "blocked" ? "Account blocked" : "Account unblocked",
    user: toAdminUser(user),
  });
}
