import { Schema, model, type Document, type Types } from 'mongoose';

export type StepType = 'single_choice' | 'multi_choice' | 'text_input';

export interface ICustomizationStep extends Document {
  key: string;
  title: string;
  promptText: string;
  stepType: StepType;
  isRequired: boolean;
  isSkippable: boolean;
  isActive: boolean;
  sortOrder: number;
  maxLength?: number;
  productIds: Types.ObjectId[];
  additionalPriceForText?: number;
  createdAt: Date;
  updatedAt: Date;
}

const customizationStepSchema = new Schema<ICustomizationStep>(
  {
    key: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    promptText: { type: String, required: true },
    stepType: {
      type: String,
      enum: ['single_choice', 'multi_choice', 'text_input'],
      required: true,
    },
    isRequired: { type: Boolean, default: true },
    isSkippable: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    maxLength: { type: Number, default: 40 },
    productIds: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    additionalPriceForText: { type: Number, default: 0 },
  },
  { timestamps: true }
);

customizationStepSchema.index({ isActive: 1, sortOrder: 1 });

export const CustomizationStep = model<ICustomizationStep>(
  'CustomizationStep',
  customizationStepSchema
);
