import { Schema, model, type Document, type Types } from 'mongoose';
import type { PaymentStatus } from './Order.js';

export type PaymentProviderName = 'monobank' | 'liqpay' | 'wayforpay' | 'mock';

export interface IPayment extends Document {
  orderId: Types.ObjectId;
  orderNumber: number;
  provider: PaymentProviderName;
  providerInvoiceId?: string;
  paymentUrl?: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  rawWebhookPayload?: Record<string, unknown>;
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderNumber: { type: Number, required: true },
    provider: {
      type: String,
      enum: ['monobank', 'liqpay', 'wayforpay', 'mock'],
      required: true,
    },
    providerInvoiceId: { type: String, unique: true, sparse: true },
    paymentUrl: { type: String },
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, default: 'UAH' },
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'cancelled', 'refunded'],
      default: 'pending',
      index: true,
    },
    rawWebhookPayload: { type: Schema.Types.Mixed },
    paidAt: { type: Date },
  },
  { timestamps: true }
);

export const Payment = model<IPayment>('Payment', paymentSchema);
