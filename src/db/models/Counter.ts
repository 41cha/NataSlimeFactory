import { Schema, model } from 'mongoose';

interface ICounter {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<ICounter>({
  _id: { type: String, required: true },
  seq: { type: Number, required: true, default: 1000 },
});

export const Counter = model<ICounter>('Counter', counterSchema);

export async function getNextOrderNumber(): Promise<number> {
  const doc = await Counter.findOneAndUpdate(
    { _id: 'orderNumber' },
    [
      {
        $set: {
          seq: { $add: [{ $ifNull: ['$seq', 1000] }, 1] },
        },
      },
    ],
    { upsert: true, new: true }
  );
  return doc.seq;
}
