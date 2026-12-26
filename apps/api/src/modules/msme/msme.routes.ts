import {
  adminMsmeApplicationsQuerySchema,
  adminSupportQuerySchema,
  adminSupportRequestSchema,
  adminUpdateBusinessSchema,
  createMeetingSchema,
  createSupportRequestSchema,
  messageSchema,
  msmeApplicationActionSchema,
  msmeApplicationSchema,
  msmeClaimSchema,
  msmeJoinSchema,
  supportCommentSchema,
  updateBusinessSchema,
  type AdminMsmeApplicationsQuery,
} from "@makershub/shared";
import { Router, type Request, type Response } from "express";
import { forbidden, validationFailed } from "../../lib/errors.js";
import { setSessionCookie } from "../../lib/session-cookie.js";
import { authenticate, currentUser, requireAdmin } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import * as meetings from "../meetings/meeting.service.js";
import { toAuthUser } from "../users/user.dto.js";
import * as msme from "./msme.service.js";

export const msmeRouter = Router();
type Params = { id: string; requestId: string; token: string };
const admin = [authenticate, requireAdmin];

const sessionMeta = (req: Request) => ({ userAgent: req.get("user-agent") ?? undefined, ip: req.ip });

// Loads a business the user may open (its owner or the admin).
const onBusiness =
  (
    handler: (access: msme.BusinessAccess, req: Request<Params>, res: Response) => Promise<unknown>,
    adminOnly = false,
  ) =>
  async (req: Request<Params>, res: Response) => {
    const access = await msme.accessBusiness(currentUser(req), req.params.id);
    if (adminOnly && access.side !== "admin") throw forbidden("Admin access required");
    await handler(access, req, res);
  };

// --- Public: connect your business, and the invitation link ---------------------------------------------------

msmeRouter.post("/applications", validateBody(msmeApplicationSchema), async (req, res) => {
  res.status(201).json({ message: "Request sent", ...(await msme.submitApplication(req.body)) });
});
msmeRouter.get("/join/:token", async (req: Request<Params>, res) => {
  res.json({ invite: await msme.getInvitation(req.params.token) });
});
msmeRouter.post("/join", validateBody(msmeJoinSchema), async (req, res) => {
  const { user, token, businessId } = await msme.joinWithNewAccount(req.body, sessionMeta(req));
  setSessionCookie(res, token);
  res.status(201).json({ message: "Welcome aboard", user: toAuthUser(user), businessId });
});
msmeRouter.post("/join/claim", authenticate, validateBody(msmeClaimSchema), async (req, res) => {
  res.json({ message: "Welcome aboard", ...(await msme.claimInvitation(currentUser(req), req.body.token)) });
});

// --- The signed-in business owner ---------------------------------------------------------------------------

msmeRouter.get("/businesses/mine", authenticate, async (req, res) => {
  res.json({ businesses: await msme.listMyBusinesses(currentUser(req)) });
});

// --- Admin ----------------------------------------------------------------------------------------------------

msmeRouter.get("/applications", ...admin, validateQuery(adminMsmeApplicationsQuerySchema), async (req, res) => {
  res.json(await msme.listApplications(req.query as unknown as AdminMsmeApplicationsQuery));
});
msmeRouter.get("/applications/:id", ...admin, async (req: Request<Params>, res) => {
  res.json({ application: await msme.getApplication(req.params.id) });
});
msmeRouter.post(
  "/applications/:id/actions",
  ...admin,
  validateBody(msmeApplicationActionSchema),
  async (req: Request<Params>, res) => {
    res.json({ application: await msme.actOnApplication(currentUser(req), req.params.id, req.body) });
  },
);
msmeRouter.get("/businesses", ...admin, async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.slice(0, 100) : undefined;
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  res.json({ businesses: await msme.listBusinessesForAdmin({ q, status }) });
});
msmeRouter.get("/support-requests", ...admin, validateQuery(adminSupportQuerySchema), async (req, res) => {
  res.json({ requests: await msme.listAllSupportRequests(req.query.status as string | undefined) });
});

// --- A business's dashboard (owner or admin) ------------------------------------------------------------------

msmeRouter.get(
  "/businesses/:id",
  authenticate,
  onBusiness(async (access, _req, res) => {
    res.json({ business: await msme.getBusiness(access) });
  }),
);
msmeRouter.patch(
  "/businesses/:id",
  authenticate,
  onBusiness(async (access, req, res) => {
    const schema = access.side === "admin" ? adminUpdateBusinessSchema : updateBusinessSchema;
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw validationFailed(parsed.error.issues.map((i) => ({ path: i.path.join("."), msg: i.message })));
    }
    res.json({ message: "Saved", business: await msme.updateBusiness(access, parsed.data) });
  }),
);
msmeRouter.get(
  "/businesses/:id/requests",
  authenticate,
  onBusiness(async (access, _req, res) => {
    res.json({ requests: await msme.listSupportRequests(access) });
  }),
);
msmeRouter.post(
  "/businesses/:id/requests",
  authenticate,
  validateBody(createSupportRequestSchema),
  onBusiness(async (access, req, res) => {
    res.status(201).json({ message: "Request sent", request: await msme.createSupportRequest(access, req.body) });
  }),
);
msmeRouter.patch(
  "/businesses/:id/requests/:requestId",
  authenticate,
  validateBody(adminSupportRequestSchema),
  onBusiness(async (access, req, res) => {
    res.json({ request: await msme.updateSupportRequestAsAdmin(access, req.params.requestId, req.body) });
  }, true),
);
msmeRouter.post(
  "/businesses/:id/requests/:requestId/comments",
  authenticate,
  validateBody(supportCommentSchema),
  onBusiness(async (access, req, res) => {
    res.status(201).json({ request: await msme.commentOnSupportRequest(access, req.params.requestId, req.body.body) });
  }),
);
msmeRouter.get(
  "/businesses/:id/messages",
  authenticate,
  onBusiness(async (access, _req, res) => {
    res.json({ messages: await msme.listMessages(access) });
  }),
);
msmeRouter.post(
  "/businesses/:id/messages",
  authenticate,
  validateBody(messageSchema),
  onBusiness(async (access, req, res) => {
    res.status(201).json({ message: await msme.sendMessage(access, req.body.body) });
  }),
);
msmeRouter.get(
  "/businesses/:id/meetings",
  authenticate,
  onBusiness(async (access, _req, res) => {
    res.json({ meetings: await meetings.listBusinessMeetings(access.user, access.business) });
  }),
);
msmeRouter.post(
  "/businesses/:id/meetings",
  authenticate,
  validateBody(createMeetingSchema),
  onBusiness(async (access, req, res) => {
    res.status(201).json({
      message: "Meeting sent",
      meeting: await meetings.createBusinessMeeting(access.user, access.side, access.business, req.body),
    });
  }),
);
