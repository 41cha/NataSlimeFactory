import { Schema, model, type Document } from 'mongoose';

export interface ICustomer extends Document {
  telegramId: number;
  username?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  locale: string;
  createdAt: Date;
  updatedAt: Date;
}

const customerSchema = new Schema<ICustomer>(
  {
    telegramId: { type: Number, required: true, unique: true, index: true },
    username: { type: String },
    firstName: { type: String },
    lastName: { type: String },
    phone: { type: String },
    locale: { type: String, default: 'uk' },
  },
  { timestamps: true }
);

export const Customer = model<ICustomer>('Customer', customerSchema);
