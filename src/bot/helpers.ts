import { Customer, type ICustomer } from '../db/models/index.js';
import type { Context } from 'grammy';

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function normalizeUkrainianPhone(raw: string): string | null {
  const digits = raw.replaceAll(/[^\d+]/g, '');
  if (/^\+380\d{9}$/.test(digits)) return digits;
  if (/^380\d{9}$/.test(digits)) return `+${digits}`;
  if (/^0\d{9}$/.test(digits)) return `+38${digits}`;
  return null;
}

export async function ensureCustomer(ctx: Context): Promise<ICustomer> {
  const from = ctx.from;
  if (!from) {
    throw new Error('Missing Telegram user info');
  }

  const customer = await Customer.findOneAndUpdate(
    { telegramId: from.id },
    {
      $setOnInsert: {
        telegramId: from.id,
        locale: 'uk',
      },
      $set: {
        username: from.username,
        ...(from.first_name ? { firstName: from.first_name } : {}),
        ...(from.last_name ? { lastName: from.last_name } : {}),
      },
    },
    { upsert: true, new: true }
  );

  return customer;
}
