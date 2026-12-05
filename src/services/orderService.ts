import {
  Order,
  getNextOrderNumber,
  type IDraftConfiguration,
  type IOrder,
  type OrderStatus,
} from '../db/models/index.js';
import { validateDraftReadyForCheckout } from './configuratorService.js';
import { notificationService, type NotificationTransport } from './notificationService.js';

export async function createOrderFromDraft(
  draft: IDraftConfiguration,
  idempotencyKey: string
): Promise<{ order: IOrder; created: boolean }> {
  const existing = await Order.findOne({ idempotencyKey });
  if (existing) {
    return { order: existing, created: false };
  }

  const { checkoutData } = draft;
  if (
    !checkoutData?.isAdultConfirmed ||
    !checkoutData.firstName ||
    !checkoutData.lastName ||
    !checkoutData.phone ||
    !checkoutData.deliveryMethod ||
    !checkoutData.city ||
    !checkoutData.addressOrLocker
  ) {
    throw new Error('Customer and delivery information is incomplete');
  }

  const { product, selections, totalPrice } = await validateDraftReadyForCheckout(draft);

  const orderNumber = await getNextOrderNumber();

  try {
    const order = await Order.create({
      orderNumber,
      customerId: draft.customerId,
      telegramId: draft.telegramId,
      draftId: draft._id,
      productId: product._id,
      productSnapshot: {
        name: product.name,
        slug: product.slug,
        basePrice: product.basePrice,
        imageUrl: product.imageUrl,
      },
      selectionsSnapshot: selections,
      budgetLimit: draft.budgetLimit,
      totalPrice,
      currency: 'UAH',
      paymentStatus: 'pending',
      orderStatus: 'awaiting_payment',
      customerInfo: {
        firstName: checkoutData.firstName,
        lastName: checkoutData.lastName,
        phone: checkoutData.phone,
        isAdultConfirmed: true,
      },
      deliveryInfo: {
        method: checkoutData.deliveryMethod,
        city: checkoutData.city,
        addressOrLocker: checkoutData.addressOrLocker,
        notes: checkoutData.deliveryNotes,
      },
      idempotencyKey,
      statusHistory: [
        {
          status: 'awaiting_payment',
          changedAt: new Date(),
          note: 'Order created, awaiting online payment',
        },
      ],
    });

    draft.status = 'converted';
    await draft.save();

    return { order, created: true };
  } catch (err: unknown) {
    // Handle concurrent race on idempotencyKey unique index
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code: number }).code === 11000
    ) {
      const concurrent = await Order.findOne({ idempotencyKey });
      if (concurrent) {
        return { order: concurrent, created: false };
      }
    }
    throw err;
  }
}

export async function updateOrderStatus(
  orderId: string,
  newStatus: OrderStatus,
  note?: string,
  notifier: NotificationTransport = notificationService
): Promise<IOrder> {
  const order = await Order.findById(orderId);
  if (!order) {
    throw new Error('Order not found');
  }

  if (newStatus !== 'cancelled' && newStatus !== 'awaiting_payment' && order.paymentStatus !== 'paid') {
    throw new Error('Cannot move unpaid order into production or shipping');
  }

  if (order.orderStatus === newStatus) {
    return order;
  }

  order.orderStatus = newStatus;
  order.statusHistory.push({
    status: newStatus,
    changedAt: new Date(),
    note,
  });
  await order.save();

  await notifier.notifyCustomerOrderStatusChanged(order);
  return order;
}

export interface AnalyticsSummary {
  totalOrders: number;
  paidOrders: number;
  unpaidOrders: number;
  totalRevenue: number;
  averageOrderValue: number;
  popularProducts: Array<{ name: string; count: number }>;
  popularColors: Array<{ name: string; count: number }>;
  popularScents: Array<{ name: string; count: number }>;
}

export async function getAnalyticsSummary(): Promise<AnalyticsSummary> {
  const [totalOrders, paidOrders, revenueAgg, popularProductsAgg, popularColorsAgg, popularScentsAgg] =
    await Promise.all([
      Order.countDocuments(),
      Order.countDocuments({ paymentStatus: 'paid' }),
      Order.aggregate<{ _id: null; revenue: number; avg: number }>([
        { $match: { paymentStatus: 'paid' } },
        { $group: { _id: null, revenue: { $sum: '$totalPrice' }, avg: { $avg: '$totalPrice' } } },
      ]),
      Order.aggregate<{ _id: string; count: number }>([
        { $match: { paymentStatus: 'paid' } },
        { $group: { _id: '$productSnapshot.name', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]),
      Order.aggregate<{ _id: string; count: number }>([
        { $match: { paymentStatus: 'paid' } },
        { $unwind: '$selectionsSnapshot' },
        { $match: { 'selectionsSnapshot.stepKey': 'color', 'selectionsSnapshot.skipped': { $ne: true } } },
        { $unwind: '$selectionsSnapshot.optionNames' },
        { $group: { _id: '$selectionsSnapshot.optionNames', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]),
      Order.aggregate<{ _id: string; count: number }>([
        { $match: { paymentStatus: 'paid' } },
        { $unwind: '$selectionsSnapshot' },
        { $match: { 'selectionsSnapshot.stepKey': 'scent', 'selectionsSnapshot.skipped': { $ne: true } } },
        { $unwind: '$selectionsSnapshot.optionNames' },
        { $group: { _id: '$selectionsSnapshot.optionNames', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]),
    ]);

  const unpaidOrders = totalOrders - paidOrders;
  const totalRevenue = revenueAgg[0]?.revenue || 0;
  const averageOrderValue = Math.round(revenueAgg[0]?.avg || 0);

  return {
    totalOrders,
    paidOrders,
    unpaidOrders,
    totalRevenue,
    averageOrderValue,
    popularProducts: popularProductsAgg.map((r) => ({ name: r._id, count: r.count })),
    popularColors: popularColorsAgg.map((r) => ({ name: r._id, count: r.count })),
    popularScents: popularScentsAgg.map((r) => ({ name: r._id, count: r.count })),
  };
}
