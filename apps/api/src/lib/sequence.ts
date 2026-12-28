import { model, Schema, type ClientSession } from "mongoose";

// Gap-free, human-friendly running numbers (invoice and ticket numbers). One document per sequence.
const counterSchema = new Schema(
  { _id: { type: String, required: true }, seq: { type: Number, required: true } },
  {
    versionKey: false,
  },
);
const CounterModel = model("Counter", counterSchema);

// Atomically takes the next number of a sequence (1, 2, 3, ...). Inside a transaction, a number taken by a
// transaction that is rolled back is given out again, so numbers never skip.
export async function nextSequence(name: string, session?: ClientSession): Promise<number> {
  const counter = await CounterModel.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after", session },
  );
  return counter!.seq;
}

export const padNumber = (value: number, width: number) => String(value).padStart(width, "0");
