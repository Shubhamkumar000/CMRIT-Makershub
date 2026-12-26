import { addDays, makerspaceDateKey } from "@makershub/shared";
import { Router } from "express";
import { now } from "../../lib/clock.js";
import { authenticate, currentUser, requireAdmin } from "../../middleware/auth.js";
import { ApplicationModel } from "../applications/application.model.js";
import { BookingModel } from "../bookings/booking.model.js";
import { EventModel } from "../events/event.model.js";
import { listMyMeetings } from "../meetings/meeting.service.js";
import { BusinessModel, MsmeApplicationModel, SupportRequestModel } from "../msme/msme.model.js";
import { closeStaleTickets } from "../tickets/ticket.service.js";
import { RecommendationModel } from "../recommendations/recommendation.model.js";
import { TicketModel } from "../tickets/ticket.model.js";
import { listStartupsForAdmin } from "../startups/startup.service.js";
import { StartupModel } from "../startups/startup.model.js";

// The admin's home page: what needs attention across every module, in one request.
export const adminOverviewRouter = Router();

adminOverviewRouter.get("/", authenticate, requireAdmin, async (req, res) => {
  await closeStaleTickets();
  const at = now();
  const today = makerspaceDateKey(at);
  const inMonth = new Date(at.getTime() + 30 * 24 * 60 * 60 * 1000);
  const [
    newApplications,
    openApplications,
    feedPending,
    discontinueRequests,
    updatesOverdue,
    unreadStartups,
    newMsme,
    msmeInDiscussion,
    supportWaiting,
    unreadBusinesses,
    openTickets,
    bookingsToday,
    upcomingEvents,
    draftEvents,
    activeStartups,
    activeBusinesses,
    meetings,
  ] = await Promise.all([
    ApplicationModel.countDocuments({ status: "submitted" }),
    ApplicationModel.countDocuments({ status: { $in: ["submitted", "in_review", "meeting_scheduled", "on_hold"] } }),
    StartupModel.countDocuments({ "feed.status": "pending" }),
    StartupModel.countDocuments({ discontinueRequest: { $ne: null } }),
    listStartupsForAdmin({ attention: "update_overdue", page: 1 }).then((r) => r.total),
    listStartupsForAdmin({ attention: "unread", page: 1 }).then((r) => r.total),
    MsmeApplicationModel.countDocuments({ status: "new" }),
    MsmeApplicationModel.countDocuments({ status: "in_discussion" }),
    SupportRequestModel.countDocuments({ status: "requested" }),
    BusinessModel.countDocuments({
      lastMessageSide: "business",
      $expr: {
        $or: [{ $eq: ["$messagesReadUpTo.admin", null] }, { $gt: ["$lastMessageId", "$messagesReadUpTo.admin"] }],
      },
    }),
    TicketModel.countDocuments({ status: { $in: ["open", "in-progress"] } }),
    BookingModel.countDocuments({ status: "confirmed", date: today }),
    EventModel.find({ status: "published", endsAt: { $gte: at }, startsAt: { $lte: inMonth } })
      .sort({ startsAt: 1 })
      .limit(5)
      .select("title slug startsAt endsAt"),
    EventModel.countDocuments({ status: "draft" }),
    StartupModel.countDocuments({ status: "incubating" }),
    BusinessModel.countDocuments({ status: "active" }),
    listMyMeetings(currentUser(req)),
  ]);
  const tomorrow = addDays(today, 1);
  // Bookings and events at risk from faults where the recommendation engine needs the admin's decision.
  const decisionsNeeded = await RecommendationModel.countDocuments({ status: "needs_decision" });
  res.json({
    decisions: { needed: decisionsNeeded },
    applications: { new: newApplications, open: openApplications },
    startups: { active: activeStartups, feedPending, discontinueRequests, updatesOverdue, unread: unreadStartups },
    msme: {
      new: newMsme,
      inDiscussion: msmeInDiscussion,
      supportWaiting,
      unread: unreadBusinesses,
      active: activeBusinesses,
    },
    tickets: { open: openTickets },
    bookings: { today: bookingsToday },
    events: {
      drafts: draftEvents,
      upcoming: upcomingEvents.map((e) => ({
        id: String(e._id),
        title: e.title,
        slug: e.slug,
        startsAt: e.startsAt.toISOString(),
        endsAt: e.endsAt.toISOString(),
      })),
    },
    // Today's and tomorrow's meetings with the incubation centre.
    meetings: meetings.filter((m) => {
      const day = makerspaceDateKey(new Date(m.scheduledAt));
      return day === today || day === tomorrow;
    }),
  });
});
