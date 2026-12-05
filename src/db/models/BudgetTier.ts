import { Schema, model, type Document } from 'mongoose';

export interface IBudgetTier extends Document {
  label: string;
  maxPrice: number;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const budgetTierSchema = new Schema<IBudgetTier>(
  {
    label: { type: String, required: true },
    maxPrice: { type: Number, required: true, min: 1 },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

budgetTierSchema.index({ isActive: 1, sortOrder: 1 });

export const BudgetTier = model<IBudgetTier>('BudgetTier', budgetTierSchema);
