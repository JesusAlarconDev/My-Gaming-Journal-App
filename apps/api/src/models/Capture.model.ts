import { Schema, model, type Types } from 'mongoose';

/** A screenshot kept in the storage. Internal: the web only sees its id and signed addresses. */
export interface CaptureDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  /** Its id in the storage. */
  publicId: string;
  width: number;
  height: number;
  bytes: number;
  /** The entry it belongs to; `null` while it is loose (uploaded and not saved, or removed). */
  entryId: Types.ObjectId | null;
  createdAt: Date;
}

const captureSchema = new Schema<CaptureDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    publicId: { type: String, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    bytes: { type: Number, required: true },
    entryId: { type: Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

captureSchema.index({ userId: 1, entryId: 1 }, { name: 'captures_of_player' });
captureSchema.index({ entryId: 1, createdAt: 1 }, { name: 'captures_by_entry' });

export const CaptureModel = model<CaptureDoc>('Capture', captureSchema);
