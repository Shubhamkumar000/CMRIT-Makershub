import { meetingNoteSchema, updateMeetingSchema } from "@makershub/shared";
import { Router, type Request } from "express";
import { authenticate, currentUser } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import * as meetings from "./meeting.service.js";

// Meetings are created from their startup or application; here they are read, changed and noted.
export const meetingRouter = Router();
type Id = Request<{ id: string }>;

meetingRouter.get("/mine", authenticate, async (req, res) => {
  res.json({ meetings: await meetings.listMyMeetings(currentUser(req)) });
});
meetingRouter.get("/:id", authenticate, async (req: Id, res) => {
  res.json({ meeting: await meetings.getMeeting(currentUser(req), req.params.id) });
});
meetingRouter.patch("/:id", authenticate, validateBody(updateMeetingSchema), async (req: Id, res) => {
  res.json({
    message: "Meeting updated and sent",
    meeting: await meetings.updateMeeting(currentUser(req), req.params.id, req.body),
  });
});
meetingRouter.post("/:id/notes", authenticate, validateBody(meetingNoteSchema), async (req: Id, res) => {
  res.status(201).json({ meeting: await meetings.addMeetingNote(currentUser(req), req.params.id, req.body.body) });
});
