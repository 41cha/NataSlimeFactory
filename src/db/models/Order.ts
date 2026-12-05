import { Schema, model, type Document, type Types } from 'mongoose';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded';

export type OrderStatus =
  | 'awaiting_payment'
  | 'awaiting_production'
  | 'in_production'
  | 'ready_for_shipping'
  | 'shipped'
  | 'completed'
  | 'cancelled';

export interface IOrderSelectionSnapshot {
  stepKey: string;
  stepTitle: string;
  optionIds: Types.ObjectId[];
  optionNames: string[];
  customText?: string;
  skipped?: boolean;
  priceDelta: number;
}

export interface IOrder extends Document {
  orderNumber: number;
  customerId: Types.ObjectId;
  telegramId: number;
  draftId?: Types.ObjectId;
  productId: Types.ObjectId;
  productSnapshot: {
    name: string;
    slug: string;
    basePrice: number;
    imageUrl?: string;
  };
  selectionsSnapshot: IOrderSelectionSnapshot[];
  budgetLimit?: number;
  totalPrice: number;
  currency: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  customerInfo: {
    firstName: string;
    lastName: string;
    phone: string;
    isAdultConfirmed: boolean;
  };
  deliveryInfo: {
    method: string;
    city: string;
    addressOrLocker: string;
    notes?: string;
  };
  idempotencyKey: string;
  statusHistory: Array<{
    status: OrderStatus;
    changedAt: Date;
    note?: string;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const orderSelectionSnapshotSchema = new Schema<IOrderSelectionSnapshot>(
  {
    stepKey: { type: String, required: true },
    stepTitle: { type: String, required: true },
    optionIds: [{ type: Schema.Types.ObjectId }],
    optionNames: [{ type: String }],
    customText: { type: String },
    skipped: { type: Boolean, default: false },
    priceDelta: { type: Number, default: 0 },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: Number, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    telegramId: { type: Number, required: true, index: true },
    draftId: { type: Schema.Types.ObjectId, ref: 'DraftConfiguration' },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    productSnapshot: {
      name: { type: String, required: true },
      slug: { type: String, required: true },
      basePrice: { type: Number, required: true },
      imageUrl: { type: String },
    },
    selectionsSnapshot: { type: [orderSelectionSnapshotSchema], default: [] },
    budgetLimit: { type: Number },
    totalPrice: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'UAH' },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'cancelled', 'refunded'],
      default: 'pending',
      index: true,
    },
    orderStatus: {
      type: String,
      enum: [
        'awaiting_payment',
        'awaiting_production',
        'in_production',
        'ready_for_shipping',
        'shipped',
        'completed',
        'cancelled',
      ],
      default: 'awaiting_payment',
      index: true,
    },
    customerInfo: {
      firstName: { type: String, required: true },
      lastName: { type: String, required: true },
      phone: { type: String, required: true },
      isAdultConfirmed: { type: Boolean, required: true },
    },
    deliveryInfo: {
      method: { type: String, required: true },
      city: { type: String, required: true },
      addressOrLocker: { type: String, required: true },
      notes: { type: String },
    },
    idempotencyKey: { type: String, required: true, unique: true },
    statusHistory: [
      {
        status: { type: String, required: true },
        changedAt: { type: Date, default: Date.now },
        note: { type: String },
        _id: false,
      },
    ],
  },
  { timestamps: true }
);

orderSchema.index({ createdAt: -1 });

export const Order = model<IOrder>('Order', orderSchema);
