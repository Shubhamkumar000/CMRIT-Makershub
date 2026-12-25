import type { SessionDocument } from "../modules/auth/session.model.js";
import type { UserDocument } from "../modules/users/user.model.js";

declare global {
  namespace Express {
    interface Request {
      // Set by the authenticate/optionalAuthenticate middleware.
      user?: UserDocument | null;
      authSession?: SessionDocument | null;
    }
  }
}

export {};
