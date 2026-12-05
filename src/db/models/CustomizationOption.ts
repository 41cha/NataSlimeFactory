import { Schema, model, type Document, type Types } from 'mongoose';

export interface ICustomizationOption extends Document {
  stepKey: string;
  name: string;
  description?: string;
  imageUrl?: string;
  colorHex?: string;
  colorEmoji?: string;
  additionalPrice: number;
  productIds: Types.ObjectId[];
  isRequired?: boolean;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
  minBudget?: number;
  maxBudget?: number;
  requiresTextInput?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const customizationOptionSchema = new Schema<ICustomizationOption>(
  {
    stepKey: { type: String, required: true, index: true },
    name: { type: String, required: true },
    description: { type: String },
    imageUrl: { type: String },
    colorHex: { type: String },
    colorEmoji: { type: String },
    additionalPrice: { type: Number, required: true, default: 0, min: 0 },
    productIds: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    minBudget: { type: Number },
    maxBudget: { type: Number },
    requiresTextInput: { type: Boolean, default: false },
  },
  { timestamps: true }
);

customizationOptionSchema.index({ stepKey: 1, isActive: 1, sortOrder: 1 });

export const CustomizationOption = model<ICustomizationOption>(
  'CustomizationOption',
  customizationOptionSchema
);
