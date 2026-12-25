import type { CreateEventInput, UpdateEventInput } from "@makershub/shared";
import { notFound } from "../../lib/errors.js";
import { EventModel } from "./event.model.js";

export const listEvents = () => EventModel.find().sort({ date: 1 });

export const createEvent = (input: CreateEventInput) =>
  EventModel.create({
    title: input.title,
    description: input.description,
    date: input.date,
    time: input.time,
    venue: input.venue,
    image: input.image || "",
    organizer: input.organizer || "CMRIT MakerSpace",
    maxAttendees: input.maxAttendees || 100,
  });

export async function updateEvent(id: string, input: UpdateEventInput) {
  const event = await EventModel.findByIdAndUpdate(id, input, { returnDocument: "after", runValidators: true });
  if (!event) throw notFound("Event not found");
  return event;
}

export async function deleteEvent(id: string) {
  const event = await EventModel.findByIdAndDelete(id);
  if (!event) throw notFound("Event not found");
}
