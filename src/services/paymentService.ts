import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { Order, Payment, type IOrder, type IPayment } from '../db/models/index.js';
import { logger } from '../utils/logger.js';
import { notificationService, type NotificationTransport } from './notificationService.js';

export interface CreateInvoiceInput {
  orderNumber: number;
  amountUah: number;
  description: string;
  webHookUrl: string;
  redirectUrl: string;
}

export interface CreateInvoiceResult {
  provider: 'monobank' | 'mock';
  providerInvoiceId: string;
  paymentUrl: string;
}

export interface MonobankWebhookPayload {
  invoiceId: string;
  status: 'created' | 'processing' | 'hold' | 'success' | 'failure' | 'reversed' | 'expired';
  failureReason?: string;
  amount: number;
  ccy: number;
  reference?: string;
  modifiedDate?: string;
}

let cachedMonobankPubKeyPem: string | null = null;

export function clearMonobankPubKeyCache(): void {
  cachedMonobankPubKeyPem = null;
}

export async function fetchMonobankPubKey(forceRefresh = false): Promise<string> {
  if (cachedMonobankPubKeyPem && !forceRefresh) {
    return cachedMonobankPubKeyPem;
  }

  const res = await fetch(`${config.MONOBANK_API_URL}/api/merchant/pubkey`, {
    method: 'GET',
    headers: { 'X-Token': config.MONOBANK_TOKEN },
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch Monobank pubkey: ${res.status}`);
  }

  const data = (await res.json()) as { key: string };
  const decoded = Buffer.from(data.key, 'base64').toString('utf8');
  cachedMonobankPubKeyPem = decoded;
  return decoded;
}

export function verifyEcdsaSignature(
  rawBody: Buffer | string,
  xSignBase64: string,
  publicKeyPem: string
): boolean {
  try {
    const signatureBuf = Buffer.from(xSignBase64, 'base64');
    const dataBuf = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody;
    return crypto.verify('sha256', dataBuf, publicKeyPem, signatureBuf);
  } catch {
    return false;
  }
}

export async function verifyMonobankWebhookSignature(
  rawBody: Buffer | string,
  xSignHeader: string | undefined
): Promise<boolean> {
  if (!xSignHeader) return false;
  const pubKey = await fetchMonobankPubKey(false);
  if (verifyEcdsaSignature(rawBody, xSignHeader, pubKey)) {
    return true;
  }
  // Retry once with refreshed public key in case Monobank rotated it
  const freshPubKey = await fetchMonobankPubKey(true);
  return verifyEcdsaSignature(rawBody, xSignHeader, freshPubKey);
}

export async function createMonobankInvoice(input: CreateInvoiceInput): Promise<CreateInvoiceResult> {
  if (!config.MONOBANK_TOKEN) {
    throw new Error('MONOBANK_TOKEN is not configured');
  }

  const response = await fetch(`${config.MONOBANK_API_URL}/api/merchant/invoice/create`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Token': config.MONOBANK_TOKEN,
    },
    body: JSON.stringify({
      amount: Math.round(input.amountUah * 100),
      ccy: 980,
      merchantPaymInfo: {
        reference: String(input.orderNumber),
        destination: input.description,
      },
      redirectUrl: input.redirectUrl,
      webHookUrl: input.webHookUrl,
      validity: 3600,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Monobank invoice creation failed (${response.status}): ${errText}`);
  }

  const data = (await response.json()) as { invoiceId: string; pageUrl: string };
  return {
    provider: 'monobank',
    providerInvoiceId: data.invoiceId,
    paymentUrl: data.pageUrl,
  };
}

export async function createMockInvoice(input: CreateInvoiceInput): Promise<CreateInvoiceResult> {
  const invoiceId = `mock_${input.orderNumber}_${crypto.randomBytes(6).toString('hex')}`;
  const baseUrl = config.PUBLIC_BASE_URL.replace(/\/$/, '');
  return {
    provider: 'mock',
    providerInvoiceId: invoiceId,
    paymentUrl: `${baseUrl}/api/payments/mock-checkout/${invoiceId}`,
  };
}

export async function createPaymentSessionForOrder(order: IOrder): Promise<IPayment> {
  if (order.paymentStatus === 'paid') {
    throw new Error('Order is already paid');
  }

  const existingPending = await Payment.findOne({
    orderId: order._id,
    status: 'pending',
  }).sort({ createdAt: -1 });

  if (existingPending && existingPending.paymentUrl) {
    return existingPending;
  }

  const baseUrl = config.PUBLIC_BASE_URL.replace(/\/$/, '');
  const invoiceInput: CreateInvoiceInput = {
    orderNumber: order.orderNumber,
    amountUah: order.totalPrice,
    description: `SLIME FACTORY — Замовлення #${order.orderNumber} (${order.productSnapshot.name})`,
    webHookUrl: `${baseUrl}/api/webhooks/monobank`,
    redirectUrl: `${baseUrl}/payment-return?order=${order.orderNumber}`,
  };

  const result =
    config.PAYMENT_PROVIDER === 'monobank' && config.MONOBANK_TOKEN
      ? await createMonobankInvoice(invoiceInput)
      : await createMockInvoice(invoiceInput);

  const payment = await Payment.create({
    orderId: order._id,
    orderNumber: order.orderNumber,
    provider: result.provider,
    providerInvoiceId: result.providerInvoiceId,
    paymentUrl: result.paymentUrl,
    amount: order.totalPrice,
    currency: 'UAH',
    status: 'pending',
  });

  return payment;
}

export interface WebhookProcessResult {
  processed: boolean;
  idempotent: boolean;
  orderNumber?: number;
  newPaymentStatus?: string;
}

export async function processPaymentWebhook(
  payload: MonobankWebhookPayload,
  notifier: NotificationTransport = notificationService
): Promise<WebhookProcessResult> {
  const payment = await Payment.findOne({ providerInvoiceId: payload.invoiceId });
  if (!payment) {
    logger.warn({ invoiceId: payload.invoiceId }, 'Webhook received for unknown invoiceId');
    return { processed: false, idempotent: false };
  }

  const order = await Order.findById(payment.orderId);
  if (!order) {
    logger.error({ paymentId: payment._id }, 'Payment references missing order');
    return { processed: false, idempotent: false };
  }

  // Non-terminal statuses
  if (
    payload.status === 'created' ||
    payload.status === 'processing' ||
    payload.status === 'hold'
  ) {
    payment.rawWebhookPayload = payload as unknown as Record<string, unknown>;
    await payment.save();
    return { processed: true, idempotent: false, orderNumber: order.orderNumber };
  }

  if (payload.status === 'success') {
    const expectedKopiykas = Math.round(order.totalPrice * 100);
    if (payload.amount !== expectedKopiykas) {
      logger.error(
        { expectedKopiykas, actual: payload.amount, orderNumber: order.orderNumber },
        'Payment amount mismatch'
      );
      throw new Error('Payment amount mismatch');
    }

    // Atomic conditional update prevents duplicate payment notifications on concurrent webhooks
    const updatedPayment = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $ne: 'paid' } },
      {
        $set: {
          status: 'paid',
          paidAt: new Date(),
          rawWebhookPayload: payload as unknown as Record<string, unknown>,
        },
      },
      { new: true }
    );

    if (!updatedPayment) {
      return {
        processed: true,
        idempotent: true,
        orderNumber: order.orderNumber,
        newPaymentStatus: 'paid',
      };
    }

    if (order.paymentStatus !== 'paid') {
      order.paymentStatus = 'paid';
      order.orderStatus = 'awaiting_production';
      order.statusHistory.push({
        status: 'awaiting_production',
        changedAt: new Date(),
        note: `Payment confirmed (${payment.provider})`,
      });
      await order.save();

      await Promise.all([
        notifier.notifyCustomerPaymentConfirmed(order),
        notifier.notifyAdminsNewPaidOrder(order),
      ]);
    }

    return {
      processed: true,
      idempotent: false,
      orderNumber: order.orderNumber,
      newPaymentStatus: 'paid',
    };
  }

  if (payload.status === 'failure' || payload.status === 'expired') {
    if (payment.status === 'paid' || order.paymentStatus === 'paid') {
      return {
        processed: true,
        idempotent: true,
        orderNumber: order.orderNumber,
        newPaymentStatus: 'paid',
      };
    }

    const mappedStatus = payload.status === 'expired' ? 'cancelled' : 'failed';
    const alreadySame = payment.status === mappedStatus;
    payment.status = mappedStatus;
    payment.rawWebhookPayload = payload as unknown as Record<string, unknown>;
    await payment.save();

    if (!alreadySame) {
      order.paymentStatus = mappedStatus;
      await order.save();
      await notifier.notifyCustomerPaymentFailed(order);
    }

    return {
      processed: true,
      idempotent: alreadySame,
      orderNumber: order.orderNumber,
      newPaymentStatus: mappedStatus,
    };
  }

  if (payload.status === 'reversed') {
    payment.status = 'refunded';
    payment.rawWebhookPayload = payload as unknown as Record<string, unknown>;
    await payment.save();

    order.paymentStatus = 'refunded';
    order.orderStatus = 'cancelled';
    order.statusHistory.push({
      status: 'cancelled',
      changedAt: new Date(),
      note: 'Payment reversed / refunded',
    });
    await order.save();

    return {
      processed: true,
      idempotent: false,
      orderNumber: order.orderNumber,
      newPaymentStatus: 'refunded',
    };
  }

  return { processed: false, idempotent: false };
}
