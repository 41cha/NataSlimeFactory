import { Schema, model, type Document, type Types } from 'mongoose';

export interface IProduct extends Document {
  slug: string;
  name: string;
  description: string;
  safetyWarning: string;
  imageUrl?: string;
  basePrice: number;
  isActive: boolean;
  allowedBudgetIds: Types.ObjectId[];
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<IProduct>(
  {
    slug: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    description: { type: String, required: true },
    safetyWarning: {
      type: String,
      default: 'Призначено для дітей 4–8 років під наглядом дорослих. Не є їстівним.',
    },
    imageUrl: { type: String },
    basePrice: { type: Number, required: true, min: 0 },
    isActive: { type: Boolean, default: true },
    allowedBudgetIds: [{ type: Schema.Types.ObjectId, ref: 'BudgetTier' }],
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

productSchema.index({ isActive: 1, sortOrder: 1 });

export const Product = model<IProduct>('Product', productSchema);
