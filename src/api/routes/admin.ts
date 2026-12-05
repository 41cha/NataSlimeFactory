import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../../config/env.js';
import {
  BudgetTier,
  CustomizationOption,
  CustomizationStep,
  Order,
  Payment,
  Product,
} from '../../db/models/index.js';
import { getAnalyticsSummary, updateOrderStatus } from '../../services/orderService.js';
import { requireAdminAuth, safeCompareStrings, signAdminToken } from '../auth.js';

const orderStatusSchema = z.object({
  orderStatus: z.enum([
    'awaiting_payment',
    'awaiting_production',
    'in_production',
    'ready_for_shipping',
    'shipped',
    'completed',
    'cancelled',
  ]),
  note: z.string().optional(),
});

const budgetSchema = z.object({
  label: z.string().min(1),
  maxPrice: z.number().positive(),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

const productSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  safetyWarning: z.string().optional(),
  imageUrl: z.string().optional(),
  basePrice: z.number().nonnegative(),
  isActive: z.boolean().default(true),
  allowedBudgetIds: z.array(z.string()).default([]),
  sortOrder: z.number().int().default(0),
});

const stepSchema = z.object({
  key: z.string().min(1),
  title: z.string().min(1),
  promptText: z.string().min(1),
  stepType: z.enum(['single_choice', 'multi_choice', 'text_input']),
  isRequired: z.boolean().default(true),
  isSkippable: z.boolean().default(false),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
  maxLength: z.number().int().positive().optional(),
  additionalPriceForText: z.number().nonnegative().optional(),
  productIds: z.array(z.string()).default([]),
});

const optionSchema = z.object({
  stepKey: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  imageUrl: z.string().optional(),
  colorHex: z.string().optional(),
  colorEmoji: z.string().optional(),
  additionalPrice: z.number().nonnegative().default(0),
  productIds: z.array(z.string()).default([]),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
  minBudget: z.number().nonnegative().optional(),
  maxBudget: z.number().nonnegative().optional(),
});

export async function registerAdminRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/admin/login', async (request, reply) => {
    const body = z
      .object({ username: z.string(), password: z.string() })
      .safeParse(request.body);
    if (!body.success) {
      return reply.code(400).send({ error: 'Username and password required' });
    }

    const userOk = safeCompareStrings(body.data.username, config.ADMIN_USERNAME);
    const passOk = safeCompareStrings(body.data.password, config.ADMIN_PASSWORD);
    if (!userOk || !passOk) {
      return reply.code(401).send({ error: 'Невірний логін або пароль' });
    }

    const token = signAdminToken(config.ADMIN_USERNAME);
    return { token, username: config.ADMIN_USERNAME };
  });

  app.register(async (protectedApp) => {
    protectedApp.addHook('preHandler', requireAdminAuth);

    protectedApp.get('/api/admin/me', async () => ({ username: config.ADMIN_USERNAME }));

    protectedApp.get('/api/admin/analytics', async () => getAnalyticsSummary());

    // Orders
    protectedApp.get('/api/admin/orders', async (request) => {
      const { orderStatus, paymentStatus, search } = request.query as {
        orderStatus?: string;
        paymentStatus?: string;
        search?: string;
      };

      const filter: Record<string, unknown> = {};
      if (orderStatus) filter.orderStatus = orderStatus;
      if (paymentStatus) filter.paymentStatus = paymentStatus;
      if (search && search.trim()) {
        const q = search.trim();
        const maybeNum = Number(q.replace('#', ''));
        if (Number.isInteger(maybeNum) && maybeNum > 0) {
          filter.orderNumber = maybeNum;
        } else {
          filter.$or = [
            { 'customerInfo.firstName': { $regex: q, $options: 'i' } },
            { 'customerInfo.lastName': { $regex: q, $options: 'i' } },
            { 'customerInfo.phone': { $regex: q, $options: 'i' } },
          ];
        }
      }

      const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(100);
      return { orders };
    });

    protectedApp.get('/api/admin/orders/:id', async (request, reply) => {
      const { id } = request.params as { id: string };
      const order = await Order.findById(id);
      if (!order) return reply.code(404).send({ error: 'Order not found' });
      const payments = await Payment.find({ orderId: order._id }).sort({ createdAt: -1 });
      return { order, payments };
    });

    protectedApp.patch('/api/admin/orders/:id/status', async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = orderStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: parsed.error.flatten() });
      }
      try {
        const order = await updateOrderStatus(id, parsed.data.orderStatus, parsed.data.note);
        return { order };
      } catch (err) {
        return reply.code(400).send({ error: (err as Error).message });
      }
    });

    // Budgets
    protectedApp.get('/api/admin/budgets', async () => {
      const budgets = await BudgetTier.find().sort({ sortOrder: 1, maxPrice: 1 });
      return { budgets };
    });

    protectedApp.post('/api/admin/budgets', async (request, reply) => {
      const parsed = budgetSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
      const budget = await BudgetTier.create(parsed.data);
      return reply.code(201).send({ budget });
    });

    protectedApp.patch('/api/admin/budgets/:id', async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = budgetSchema.partial().safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
      const budget = await BudgetTier.findByIdAndUpdate(id, parsed.data, { new: true });
      if (!budget) return reply.code(404).send({ error: 'Not found' });
      return { budget };
    });

    protectedApp.delete('/api/admin/budgets/:id', async (request) => {
      const { id } = request.params as { id: string };
      await BudgetTier.findByIdAndDelete(id);
      return { ok: true };
    });

    // Products
    protectedApp.get('/api/admin/products', async () => {
      const products = await Product.find().sort({ sortOrder: 1 });
      return { products };
    });

    protectedApp.post('/api/admin/products', async (request, reply) => {
      const parsed = productSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
      const product = await Product.create(parsed.data);
      return reply.code(201).send({ product });
    });

    protectedApp.patch('/api/admin/products/:id', async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = productSchema.partial().safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
      const product = await Product.findByIdAndUpdate(id, parsed.data, { new: true });
      if (!product) return reply.code(404).send({ error: 'Not found' });
      return { product };
    });

    protectedApp.delete('/api/admin/products/:id', async (request) => {
      const { id } = request.params as { id: string };
      await Product.findByIdAndDelete(id);
      return { ok: true };
    });

    // Customization Steps
    protectedApp.get('/api/admin/steps', async () => {
      const steps = await CustomizationStep.find().sort({ sortOrder: 1 });
      return { steps };
    });

    protectedApp.post('/api/admin/steps', async (request, reply) => {
      const parsed = stepSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
      const step = await CustomizationStep.create(parsed.data);
      return reply.code(201).send({ step });
    });

    protectedApp.patch('/api/admin/steps/:id', async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = stepSchema.partial().safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
      const step = await CustomizationStep.findByIdAndUpdate(id, parsed.data, { new: true });
      if (!step) return reply.code(404).send({ error: 'Not found' });
      return { step };
    });

    // Customization Options
    protectedApp.get('/api/admin/options', async (request) => {
      const { stepKey } = request.query as { stepKey?: string };
      const filter = stepKey ? { stepKey } : {};
      const options = await CustomizationOption.find(filter).sort({ stepKey: 1, sortOrder: 1 });
      return { options };
    });

    protectedApp.post('/api/admin/options', async (request, reply) => {
      const parsed = optionSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
      const option = await CustomizationOption.create(parsed.data);
      return reply.code(201).send({ option });
    });

    protectedApp.patch('/api/admin/options/:id', async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = optionSchema.partial().safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
      const option = await CustomizationOption.findByIdAndUpdate(id, parsed.data, { new: true });
      if (!option) return reply.code(404).send({ error: 'Not found' });
      return { option };
    });

    protectedApp.delete('/api/admin/options/:id', async (request) => {
      const { id } = request.params as { id: string };
      await CustomizationOption.findByIdAndDelete(id);
      return { ok: true };
    });
  });
}
