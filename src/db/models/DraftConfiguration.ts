import { Schema, model, type Document, type Types } from 'mongoose';

export interface IDraftSelection {
  stepKey: string;
  stepTitle: string;
  optionIds: Types.ObjectId[];
  optionNames: string[];
  customText?: string;
  skipped?: boolean;
  priceDelta: number;
}

export interface IDraftCheckoutData {
  isAdultConfirmed?: boolean;
  firstName?: string;
  lastName?: string;
  phone?: string;
  deliveryMethod?: string;
  city?: string;
  addressOrLocker?: string;
  deliveryNotes?: string;
}

export type DraftStatus = 'active' | 'converted' | 'discarded';

export interface IDraftConfiguration extends Document {
  customerId: Types.ObjectId;
  telegramId: number;
  budgetTierId?: Types.ObjectId;
  budgetLabel?: string;
  budgetLimit?: number;
  budgetConfirmedOverride: boolean;
  productId?: Types.ObjectId;
  selections: IDraftSelection[];
  currentPhase:
    | 'budget'
    | 'product'
    | 'configuring'
    | 'summary'
    | 'edit_menu'
    | 'checkout_adult'
    | 'checkout_name'
    | 'checkout_phone'
    | 'checkout_delivery_method'
    | 'checkout_city'
    | 'checkout_address'
    | 'checkout_notes'
    | 'checkout_review';
  currentStepIndex: number;
  editingReturnToSummary: boolean;
  awaitingTextForStepKey?: string;
  pendingBudgetOverride?: {
    stepKey: string;
    optionId: string;
    projectedPrice: number;
  };
  calculatedPrice: number;
  checkoutData: IDraftCheckoutData;
  status: DraftStatus;
  createdAt: Date;
  updatedAt: Date;
}

const draftSelectionSchema = new Schema<IDraftSelection>(
  {
    stepKey: { type: String, required: true },
    stepTitle: { type: String, required: true },
    optionIds: [{ type: Schema.Types.ObjectId, ref: 'CustomizationOption' }],
    optionNames: [{ type: String }],
    customText: { type: String },
    skipped: { type: Boolean, default: false },
    priceDelta: { type: Number, default: 0 },
  },
  { _id: false }
);

const draftConfigurationSchema = new Schema<IDraftConfiguration>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    telegramId: { type: Number, required: true, index: true },
    budgetTierId: { type: Schema.Types.ObjectId, ref: 'BudgetTier' },
    budgetLabel: { type: String },
    budgetLimit: { type: Number },
    budgetConfirmedOverride: { type: Boolean, default: false },
    productId: { type: Schema.Types.ObjectId, ref: 'Product' },
    selections: { type: [draftSelectionSchema], default: [] },
    currentPhase: {
      type: String,
      enum: [
        'budget',
        'product',
        'configuring',
        'summary',
        'edit_menu',
        'checkout_adult',
        'checkout_name',
        'checkout_phone',
        'checkout_delivery_method',
        'checkout_city',
        'checkout_address',
        'checkout_notes',
        'checkout_review',
      ],
      default: 'budget',
    },
    currentStepIndex: { type: Number, default: 0 },
    editingReturnToSummary: { type: Boolean, default: false },
    awaitingTextForStepKey: { type: String },
    pendingBudgetOverride: {
      type: {
        stepKey: String,
        optionId: String,
        projectedPrice: Number,
      },
      _id: false,
    },
    calculatedPrice: { type: Number, default: 0 },
    checkoutData: {
      type: {
        isAdultConfirmed: Boolean,
        firstName: String,
        lastName: String,
        phone: String,
        deliveryMethod: String,
        city: String,
        addressOrLocker: String,
        deliveryNotes: String,
      },
      default: {},
      _id: false,
    },
    status: {
      type: String,
      enum: ['active', 'converted', 'discarded'],
      default: 'active',
      index: true,
    },
  },
  { timestamps: true }
);

draftConfigurationSchema.index({ telegramId: 1, status: 1 });

export const DraftConfiguration = model<IDraftConfiguration>(
  'DraftConfiguration',
  draftConfigurationSchema
);
