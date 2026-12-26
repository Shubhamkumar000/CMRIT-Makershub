import { endMentorshipSchema, mentorSchema, mentorshipResponseSchema, updateMentorSchema } from "@makershub/shared";
import { Router, type Request } from "express";
import { authenticate, currentUser, requireAdmin } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import * as mentors from "./mentor.service.js";

export const mentorRouter = Router();
type Id = Request<{ id: string }>;

// The signed-in mentor: their profile and the startups that asked them or that they mentor.
mentorRouter.get("/me", authenticate, async (req, res) => {
  res.json(await mentors.getMyMentoring(currentUser(req)));
});
mentorRouter.post(
  "/me/mentorships/:id/respond",
  authenticate,
  validateBody(mentorshipResponseSchema),
  async (req: Id, res) => {
    const mentorship = await mentors.respondToRequest(currentUser(req), req.params.id, req.body.accept, req.body.note);
    res.json({ message: req.body.accept ? "You are now their mentor" : "Request declined", mentorship });
  },
);
mentorRouter.post("/me/mentorships/:id/end", authenticate, validateBody(endMentorshipSchema), async (req: Id, res) => {
  await mentors.endAsMentor(currentUser(req), req.params.id, req.body.reason);
  res.json({ message: "Mentorship ended" });
});

// Admin: the mentor list.
const admin = [authenticate, requireAdmin];
mentorRouter.get("/", ...admin, async (req, res) => {
  res.json({ mentors: await mentors.listMentorsForAdmin(req.query.archived === "true") });
});
mentorRouter.post("/", ...admin, validateBody(mentorSchema), async (req, res) => {
  res.status(201).json({ message: "Mentor added", mentor: await mentors.createMentor(req.body) });
});
mentorRouter.patch("/:id", ...admin, validateBody(updateMentorSchema), async (req: Id, res) => {
  res.json({ message: "Mentor updated", mentor: await mentors.updateMentor(req.params.id, req.body) });
});
