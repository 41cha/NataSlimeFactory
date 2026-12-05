import type { Bot } from 'grammy';
import { config } from '../config/env.js';
import { t } from '../i18n/index.js';
import type { IOrder } from '../db/models/index.js';
import { logger } from '../utils/logger.js';

export interface NotificationTransport {
  notifyAdminsNewPaidOrder(order: IOrder): Promise<void>;
  notifyCustomerPaymentConfirmed(order: IOrder): Promise<void>;
  notifyCustomerPaymentFailed(order: IOrder): Promise<void>;
  notifyCustomerOrderStatusChanged(order: IOrder): Promise<void>;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function formatOrderSpecLines(order: IOrder): string {
  const lines = [`<b>Продукт:</b> ${escapeHtml(order.productSnapshot.name)}`];
  for (const sel of order.selectionsSnapshot) {
    if (sel.skipped) continue;
    const value = sel.customText
      ? `"${escapeHtml(sel.customText)}"`
      : sel.optionNames.map(escapeHtml).join(', ');
    if (value) {
      lines.push(`<b>${escapeHtml(sel.stepTitle)}:</b> ${value}`);
    }
  }
  return lines.join('\n');
}

export class TelegramNotificationService implements NotificationTransport {
  private bot: Bot | null = null;

  setBot(bot: Bot): void {
    this.bot = bot;
  }

  async notifyAdminsNewPaidOrder(order: IOrder): Promise<void> {
    if (!this.bot || config.adminTelegramIdList.length === 0) {
      logger.info({ orderNumber: order.orderNumber }, 'Admin notification skipped (no bot or admin IDs)');
      return;
    }

    const dict = t('uk');
    const text =
      `🆕 <b>НОВЕ ОПЛАЧЕНЕ ЗАМОВЛЕННЯ #${order.orderNumber}</b>\n\n` +
      `💳 Оплата: <b>${dict.paymentStatusLabels[order.paymentStatus] || order.paymentStatus}</b>\n` +
      `📋 Статус: <b>${dict.orderStatusLabels[order.orderStatus] || order.orderStatus}</b>\n\n` +
      `👤 <b>Клієнт:</b> ${escapeHtml(order.customerInfo.firstName)} ${escapeHtml(order.customerInfo.lastName)}\n` +
      `📱 <b>Телефон:</b> ${escapeHtml(order.customerInfo.phone)}\n` +
      `🚚 <b>Доставка:</b> ${escapeHtml(order.deliveryInfo.method)}, ${escapeHtml(order.deliveryInfo.city)}, ${escapeHtml(order.deliveryInfo.addressOrLocker)}` +
      (order.deliveryInfo.notes ? `\n📝 <b>Коментар:</b> ${escapeHtml(order.deliveryInfo.notes)}` : '') +
      `\n\n🧾 <b>Специфікація виробництва:</b>\n${formatOrderSpecLines(order)}\n\n` +
      `💰 <b>Сплачено: ${order.totalPrice} ₴</b>`;

    for (const adminId of config.adminTelegramIdList) {
      try {
        await this.bot.api.sendMessage(adminId, text, { parse_mode: 'HTML' });
      } catch (err) {
        logger.error({ err, adminId, orderNumber: order.orderNumber }, 'Failed to notify admin');
      }
    }
  }

  async notifyCustomerPaymentConfirmed(order: IOrder): Promise<void> {
    if (!this.bot) return;
    const dict = t('uk');
    try {
      await this.bot.api.sendMessage(
        order.telegramId,
        dict.paymentConfirmedCustomer(order.orderNumber, order.productSnapshot.name, order.totalPrice),
        { parse_mode: 'HTML' }
      );
    } catch (err) {
      logger.error({ err, orderNumber: order.orderNumber }, 'Failed to notify customer of payment');
    }
  }

  async notifyCustomerPaymentFailed(order: IOrder): Promise<void> {
    if (!this.bot) return;
    const dict = t('uk');
    try {
      await this.bot.api.sendMessage(
        order.telegramId,
        dict.paymentFailedCustomer(order.orderNumber),
        { parse_mode: 'HTML' }
      );
    } catch (err) {
      logger.error({ err, orderNumber: order.orderNumber }, 'Failed to notify customer of payment failure');
    }
  }

  async notifyCustomerOrderStatusChanged(order: IOrder): Promise<void> {
    if (!this.bot) return;
    const dict = t('uk');
    const label = dict.orderStatusLabels[order.orderStatus] || order.orderStatus;
    try {
      await this.bot.api.sendMessage(
        order.telegramId,
        dict.statusChangeNotification(order.orderNumber, label),
        { parse_mode: 'HTML' }
      );
    } catch (err) {
      logger.error({ err, orderNumber: order.orderNumber }, 'Failed to notify customer of status change');
    }
  }
}

export const notificationService = new TelegramNotificationService();
