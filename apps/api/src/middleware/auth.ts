import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config/env.js";
import { AppError, forbidden, unauthorized } from "../lib/errors.js";
import { UserModel, type UserDocument } from "../modules/users/user.model.js";

type TokenPayload = { userId: string; role: string };

const readBearerToken = (req: Request) => {
  const header = req.headers.authorization;
  return header ? header.split(" ")[1] : undefined;
};

const findUserForToken = async (token: string) => {
  const decoded = jwt.verify(token, config.jwtSecret) as TokenPayload;
  return UserModel.findById(decoded.userId).select("-password");
};

// Requires a valid bearer token for an existing user.
export const authenticate = async (req: Request, _res: Response, next: NextFunction) => {
  const token = readBearerToken(req);
  if (!token) {
    throw unauthorized("Access token required");
  }

  let user: UserDocument | null;
  try {
    user = await findUserForToken(token);
  } catch {
    throw new AppError(403, "Invalid or expired token", "INVALID_TOKEN");
  }
  if (!user) {
    throw unauthorized("Invalid token - user not found");
  }

  req.user = user;
  next();
};

// Attaches the user when a valid token is present; otherwise continues anonymously.
export const optionalAuthenticate = async (req: Request, _res: Response, next: NextFunction) => {
  const token = readBearerToken(req);
  req.user = null;
  if (token) {
    try {
      req.user = await findUserForToken(token);
    } catch {
      req.user = null;
    }
  }
  next();
};

export const requireAdmin = (req: Request, _res: Response, next: NextFunction) => {
  if (req.user?.role !== "admin") {
    throw forbidden("Admin access required");
  }
  next();
};

export const requireStudentOrMsme = (req: Request, _res: Response, next: NextFunction) => {
  if (req.user?.role !== "student" && req.user?.role !== "msme") {
    throw forbidden("Student/MSME access required");
  }
  next();
};

// The authenticated user, for handlers behind `authenticate`.
export const currentUser = (req: Request): UserDocument => {
  if (!req.user) {
    throw unauthorized("Access token required");
  }
  return req.user;
};
