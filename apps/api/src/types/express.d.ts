import type { UserDocument } from "../modules/users/user.model.js";

declare global {
  namespace Express {
    interface Request {
      // Set by the authenticate/optionalAuthenticate middleware.
      user?: UserDocument | null;
    }
  }
}

export {};
