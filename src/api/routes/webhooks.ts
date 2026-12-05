import type { FastifyInstance } from 'fastify';
import { config } from '../../config/env.js';
import { Payment } from '../../db/models/index.js';
import {
  processPaymentWebhook,
  verifyMonobankWebhookSignature,
  type MonobankWebhookPayload,
} from '../../services/paymentService.js';
import { logger } from '../../utils/logger.js';

export async function registerWebhookRoutes(app: FastifyInstance): Promise<void> {
  // Capture raw body for ECDSA X-Sign verification on Monobank webhooks
  app.addContentTypeParser(
    'application/json',
    { parseAs: 'string' },
    (req, body, done) => {
      try {
        (req as unknown as { rawBody?: string }).rawBody = body as string;
        const parsed = body ? JSON.parse(body as string) : {};
        done(null, parsed);
      } catch (err) {
        done(err as Error, undefined);
      }
    }
  );

  app.post('/api/webhooks/monobank', async (request, reply) => {
    const rawBody = (request as unknown as { rawBody?: string }).rawBody || JSON.stringify(request.body);
    const xSign = request.headers['x-sign'] as string | undefined;

    if (config.PAYMENT_PROVIDER === 'monobank') {
      const valid = await verifyMonobankWebhookSignature(rawBody, xSign);
      if (!valid) {
        logger.warn('Rejected Monobank webhook with invalid X-Sign signature');
        return reply.code(401).send({ error: 'Invalid signature' });
      }
    }

    const payload = request.body as MonobankWebhookPayload;
    if (!payload?.invoiceId || !payload?.status) {
      return reply.code(400).send({ error: 'Invalid webhook payload' });
    }

    const result = await processPaymentWebhook(payload);
    return reply.code(200).send({ ok: true, ...result });
  });

  app.get('/api/payments/mock-checkout/:invoiceId', async (request, reply) => {
    if (config.PAYMENT_PROVIDER !== 'mock') {
      return reply.code(404).send({ error: 'Mock checkout disabled' });
    }
    const { invoiceId } = request.params as { invoiceId: string };
    const payment = await Payment.findOne({ providerInvoiceId: invoiceId });
    if (!payment) {
      return reply.code(404).type('text/html').send('<h1>Рахунок не знайдено</h1>');
    }

    const html = `<!doctype html>
<html lang="uk">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Тестова оплата #${payment.orderNumber}</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #fff7fb; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; }
    .card { background: white; border-radius: 20px; padding: 32px; max-width: 420px; width: 90%; box-shadow: 0 12px 32px rgba(236, 72, 153, 0.14); text-align: center; }
    h1 { color: #be185d; margin-top: 0; font-size: 22px; }
    .amount { font-size: 32px; font-weight: 800; color: #1f2937; margin: 16px 0; }
    button { width: 100%; padding: 14px; border: none; border-radius: 12px; font-size: 16px; font-weight: 700; cursor: pointer; margin-top: 10px; }
    .pay { background: #ec4899; color: white; }
    .fail { background: #f3f4f6; color: #374151; }
  </style>
</head>
<body>
  <div class="card">
    <h1>🧪 Тестовий еквайринг SLIME FACTORY</h1>
    <p>Замовлення <strong>#${payment.orderNumber}</strong></p>
    <div class="amount">${payment.amount} ₴</div>
    <p>Статус: <strong>${payment.status}</strong></p>
    <form method="post" action="/api/payments/mock-checkout/${invoiceId}?result=success">
      <button class="pay" type="submit">✅ Імітувати успішну оплату</button>
    </form>
    <form method="post" action="/api/payments/mock-checkout/${invoiceId}?result=failure">
      <button class="fail" type="submit">❌ Імітувати помилку оплати</button>
    </form>
  </div>
</body>
</html>`;
    return reply.type('text/html').send(html);
  });

  app.post('/api/payments/mock-checkout/:invoiceId', async (request, reply) => {
    if (config.PAYMENT_PROVIDER !== 'mock') {
      return reply.code(404).send({ error: 'Mock checkout disabled' });
    }
    const { invoiceId } = request.params as { invoiceId: string };
    const { result } = request.query as { result?: string };
    const payment = await Payment.findOne({ providerInvoiceId: invoiceId });
    if (!payment) {
      return reply.code(404).send({ error: 'Invoice not found' });
    }

    await processPaymentWebhook({
      invoiceId,
      status: result === 'success' ? 'success' : 'failure',
      amount: Math.round(payment.amount * 100),
      ccy: 980,
    });

    return reply.redirect(`/payment-return?order=${payment.orderNumber}`);
  });

  app.get('/payment-return', async (request, reply) => {
    const { order } = request.query as { order?: string };
    const html = `<!doctype html>
<html lang="uk">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>SLIME FACTORY — Оплата</title>
<style>
body { font-family: system-ui, sans-serif; background: #fdf2f8; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; }
.box { background:white; padding:32px; border-radius:20px; text-align:center; max-width:420px; box-shadow:0 10px 30px rgba(0,0,0,0.08); }
h1 { color:#db2777; }
</style></head>
<body><div class="box">
  <h1>SLIME FACTORY 🧁</h1>
  <p>Замовлення <strong>#${order || ''}</strong> оброблено.</p>
  <p>Поверніться в Telegram-бот — ми надішлемо вам підтвердження статусу оплати!</p>
</div></body></html>`;
    return reply.type('text/html').send(html);
  });
}
