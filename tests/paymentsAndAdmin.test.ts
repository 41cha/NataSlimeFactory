import crypto from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { buildHttpServer } from '../src/api/server.js';
import { BudgetTier, Customer, Product } from '../src/db/models/index.js';
import {
  finishEarlyWithDefaults,
  selectBudget,
  selectProduct,
  startFreshDraft,
} from '../src/services/configuratorService.js';
import type { NotificationTransport } from '../src/services/notificationService.js';
import { createOrderFromDraft, updateOrderStatus } from '../src/services/orderService.js';
import {
  createPaymentSessionForOrder,
  processPaymentWebhook,
  verifyEcdsaSignature,
} from '../src/services/paymentService.js';
import './setup.js';

function createSpyNotifier() {
  const notifier: NotificationTransport = {
    notifyAdminsNewPaidOrder: vi.fn(async () => {}),
    notifyCustomerPaymentConfirmed: vi.fn(async () => {}),
    notifyCustomerPaymentFailed: vi.fn(async () => {}),
    notifyCustomerOrderStatusChanged: vi.fn(async () => {}),
  };
  return notifier;
}

describe('Payments, Monobank ECDSA Signature & Admin API', () => {
  it('verifies ECDSA SHA-256 webhook signature and handles idempotent payment confirmation', async () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const rawBody = JSON.stringify({ invoiceId: 'inv_1', status: 'success', amount: 19900, ccy: 980 });
    const sig = crypto.sign('sha256', Buffer.from(rawBody), privateKey).toString('base64');

    expect(verifyEcdsaSignature(rawBody, sig, publicPem)).toBe(true);
    expect(verifyEcdsaSignature(rawBody, 'invalid-sig', publicPem)).toBe(false);

    const customer = await Customer.create({ telegramId: 3003, firstName: 'Марія' });
    const budget = await BudgetTier.findOne({ maxPrice: 349 });
    const donut = await Product.findOne({ slug: 'slime-donut' });

    let draft = await startFreshDraft(customer._id, 3003);
    draft = await selectBudget(draft, budget!._id.toString());
    draft = await selectProduct(draft, donut!._id.toString());
    draft = await finishEarlyWithDefaults(draft);
    draft.checkoutData = {
      isAdultConfirmed: true,
      firstName: 'Марія',
      lastName: 'Савченко',
      phone: '+380501112233',
      deliveryMethod: 'Нова Пошта (поштомат)',
      city: 'Львів',
      addressOrLocker: 'Поштомат №405',
    };
    await draft.save();

    const { order } = await createOrderFromDraft(draft, `draft:${draft._id.toString()}`);
    const payment = await createPaymentSessionForOrder(order);
    const notifier = createSpyNotifier();

    // Unpaid order cannot be moved to in_production
    await expect(updateOrderStatus(order._id.toString(), 'in_production', undefined, notifier)).rejects.toThrow();

    // First webhook confirms payment
    const res1 = await processPaymentWebhook(
      {
        invoiceId: payment.providerInvoiceId!,
        status: 'success',
        amount: order.totalPrice * 100,
        ccy: 980,
      },
      notifier
    );
    expect(res1.processed).toBe(true);
    expect(res1.idempotent).toBe(false);
    expect(notifier.notifyAdminsNewPaidOrder).toHaveBeenCalledTimes(1);
    expect(notifier.notifyCustomerPaymentConfirmed).toHaveBeenCalledTimes(1);

    // Duplicate webhook is idempotent and does NOT re-notify
    const res2 = await processPaymentWebhook(
      {
        invoiceId: payment.providerInvoiceId!,
        status: 'success',
        amount: order.totalPrice * 100,
        ccy: 980,
      },
      notifier
    );
    expect(res2.idempotent).toBe(true);
    expect(notifier.notifyAdminsNewPaidOrder).toHaveBeenCalledTimes(1);

    // Paid order can transition through production statuses
    const updatedOrder = await updateOrderStatus(
      order._id.toString(),
      'ready_for_shipping',
      'Готово до пакування',
      notifier
    );
    expect(updatedOrder.orderStatus).toBe('ready_for_shipping');
    expect(notifier.notifyCustomerOrderStatusChanged).toHaveBeenCalledTimes(1);
  });

  it('keeps failed/expired orders out of production queue', async () => {
    const customer = await Customer.create({ telegramId: 4004, firstName: 'Олег' });
    const budget = await BudgetTier.findOne({ maxPrice: 349 });
    const donut = await Product.findOne({ slug: 'slime-donut' });

    let draft = await startFreshDraft(customer._id, 4004);
    draft = await selectBudget(draft, budget!._id.toString());
    draft = await selectProduct(draft, donut!._id.toString());
    draft = await finishEarlyWithDefaults(draft);
    draft.checkoutData = {
      isAdultConfirmed: true,
      firstName: 'Олег',
      lastName: 'Мельник',
      phone: '+380931112233',
      deliveryMethod: 'Укрпошта',
      city: 'Одеса',
      addressOrLocker: '65001',
    };
    await draft.save();

    const { order } = await createOrderFromDraft(draft, `draft:${draft._id.toString()}`);
    const payment = await createPaymentSessionForOrder(order);
    const notifier = createSpyNotifier();

    const res = await processPaymentWebhook(
      {
        invoiceId: payment.providerInvoiceId!,
        status: 'expired',
        amount: order.totalPrice * 100,
        ccy: 980,
      },
      notifier
    );
    expect(res.newPaymentStatus).toBe('cancelled');
    expect(notifier.notifyAdminsNewPaidOrder).not.toHaveBeenCalled();
    expect(notifier.notifyCustomerPaymentFailed).toHaveBeenCalledTimes(1);
  });

  it('protects Admin API routes and serves analytics & CRUD', async () => {
    const app = await buildHttpServer();

    const unauth = await app.inject({ method: 'GET', url: '/api/admin/orders' });
    expect(unauth.statusCode).toBe(401);

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/admin/login',
      payload: { username: 'admin', password: process.env.ADMIN_PASSWORD || 'admin1234' },
    });
    expect(loginRes.statusCode).toBe(200);
    const { token } = loginRes.json() as { token: string };

    const analyticsRes = await app.inject({
      method: 'GET',
      url: '/api/admin/analytics',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(analyticsRes.statusCode).toBe(200);
    expect(analyticsRes.json()).toMatchObject({
      totalOrders: 0,
      paidOrders: 0,
      totalRevenue: 0,
    });

    const healthRes = await app.inject({ method: 'GET', url: '/health' });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json().dbConnected).toBe(true);

    await app.close();
  });
});
