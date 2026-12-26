import {
  adminApplicationNoteSchema,
  adminApplicationsQuerySchema,
  adminSetApplicationStatusSchema,
  createMeetingSchema,
  incubateApplicationSchema,
  submitApplicationSchema,
  updateApplicationAnswersSchema,
  withdrawApplicationSchema,
  type AdminApplicationsQuery,
} from "@makershub/shared";
import { Router, type Request } from "express";
import { authenticate, currentUser, requireAdmin, requireMember } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import * as applications from "./application.service.js";

export const applicationRouter = Router();
type Id = Request<{ id: string }>;

const admin = [authenticate, requireAdmin];

// Applicants (logged-in students, faculty and visitors).
applicationRouter.post("/", authenticate, requireMember, validateBody(submitApplicationSchema), async (req, res) => {
  const application = await applications.submitApplication(currentUser(req), req.body);
  res.status(201).json({ message: "Application submitted", application });
});
applicationRouter.get("/mine", authenticate, requireMember, async (req, res) => {
  res.json({ applications: await applications.listMyApplications(currentUser(req)) });
});

// Admin.
applicationRouter.get("/", ...admin, validateQuery(adminApplicationsQuerySchema), async (req, res) => {
  res.json(await applications.listApplicationsForAdmin(req.query as unknown as AdminApplicationsQuery));
});
applicationRouter.post("/:id/open", ...admin, async (req: Id, res) => {
  res.json(await applications.openApplication(currentUser(req), req.params.id));
});
applicationRouter.post("/:id/status", ...admin, validateBody(adminSetApplicationStatusSchema), async (req: Id, res) => {
  res.json({
    message: "Status updated",
    ...(await applications.setStatusAsAdmin(currentUser(req), req.params.id, req.body)),
  });
});
applicationRouter.post("/:id/notes", ...admin, validateBody(adminApplicationNoteSchema), async (req: Id, res) => {
  res.status(201).json(await applications.addAdminNote(currentUser(req), req.params.id, req.body.body));
});
applicationRouter.post("/:id/meetings", ...admin, validateBody(createMeetingSchema), async (req: Id, res) => {
  res.status(201).json({
    message: "Meeting scheduled and sent",
    ...(await applications.scheduleReviewMeeting(currentUser(req), req.params.id, req.body)),
  });
});
applicationRouter.post("/:id/incubate", ...admin, validateBody(incubateApplicationSchema), async (req: Id, res) => {
  res
    .status(201)
    .json({
      message: "Startup incubated",
      ...(await applications.incubate(currentUser(req), req.params.id, req.body)),
    });
});
applicationRouter.post("/:id/summary", ...admin, async (req: Id, res) => {
  res.json({ summary: await applications.regenerateSummary(currentUser(req), req.params.id) });
});

// Applicant or admin.
applicationRouter.get("/:id", authenticate, async (req: Id, res) => {
  res.json(await applications.getApplication(currentUser(req), req.params.id));
});
applicationRouter.put(
  "/:id",
  authenticate,
  requireMember,
  validateBody(updateApplicationAnswersSchema),
  async (req: Id, res) => {
    const application = await applications.updateAnswers(currentUser(req), req.params.id, req.body.answers);
    res.json({ message: "Application updated", application });
  },
);
applicationRouter.post(
  "/:id/withdraw",
  authenticate,
  requireMember,
  validateBody(withdrawApplicationSchema),
  async (req: Id, res) => {
    const application = await applications.withdrawApplication(currentUser(req), req.params.id, req.body.reason);
    res.json({ message: "Application withdrawn", application });
  },
);
