import { Bot, InlineKeyboard, Keyboard, type Context } from 'grammy';
import { config } from '../config/env.js';
import {
  DraftConfiguration,
  Order,
  Payment,
  Product,
  type IDraftConfiguration,
} from '../db/models/index.js';
import { t } from '../i18n/index.js';
import {
  applySingleChoice,
  applyTextSelection,
  confirmMultiChoiceStep,
  finishEarlyWithDefaults,
  getApplicableStepsForProduct,
  getOrCreateActiveDraft,
  selectBudget,
  selectProduct,
  skipStep,
  startFreshDraft,
  toggleMultiChoice,
  validateDraftReadyForCheckout,
} from '../services/configuratorService.js';
import { createOrderFromDraft } from '../services/orderService.js';
import { createPaymentSessionForOrder, processPaymentWebhook } from '../services/paymentService.js';
import { logger } from '../utils/logger.js';
import { ensureCustomer, escapeHtml, normalizeUkrainianPhone } from './helpers.js';
import { formatDraftSummaryHtml, renderDraftStep, sendOrEdit, showWelcomeScreen } from './renderers.js';

const inFlightUsers = new Set<number>();

async function withUserLock(telegramId: number, fn: () => Promise<void>): Promise<void> {
  if (inFlightUsers.has(telegramId)) {
    return;
  }
  inFlightUsers.add(telegramId);
  try {
    await fn();
  } finally {
    inFlightUsers.delete(telegramId);
  }
}

export function createTelegramBot(token: string): Bot {
  const bot = new Bot(token);
  const dict = t('uk');

  bot.catch((err) => {
    logger.error({ err: err.error, update: err.ctx.update }, 'Telegram bot error');
  });

  bot.command('start', async (ctx) => {
    await ensureCustomer(ctx);
    await showWelcomeScreen(ctx, false);
  });

  bot.command('orders', async (ctx) => {
    await ensureCustomer(ctx);
    await showMyOrders(ctx, false);
  });

  bot.on('callback_query:data', async (ctx) => {
    const telegramId = ctx.from?.id;
    if (!telegramId) return;
    await ctx.answerCallbackQuery().catch(() => {});

    await withUserLock(telegramId, async () => {
      const data = ctx.callbackQuery.data;
      const customer = await ensureCustomer(ctx);

      try {
        if (data === 'nav:home') {
          await showWelcomeScreen(ctx, true);
          return;
        }

        if (data === 'nav:how_it_works') {
          const kb = new InlineKeyboard()
            .text(dict.btnCreateProduct, 'nav:create')
            .row()
            .text(dict.btnBackToMenu, 'nav:home');
          await sendOrEdit(ctx, dict.howItWorksText, kb, true);
          return;
        }

        if (data === 'nav:support') {
          const kb = new InlineKeyboard().text(dict.btnBackToMenu, 'nav:home');
          await sendOrEdit(ctx, dict.supportText(escapeHtml(config.SUPPORT_CONTACT)), kb, true);
          return;
        }

        if (data === 'nav:gallery') {
          const products = await Product.find({ isActive: true }).sort({ sortOrder: 1 });
          const lines = ['🖼 <b>Галерея сенсорних десертів</b>\n'];
          const kb = new InlineKeyboard();
          for (const p of products) {
            lines.push(
              `🍩 <b>${escapeHtml(p.name)}</b> — від <b>${p.basePrice} ₴</b>\n` +
                `${escapeHtml(p.description)}\n` +
                `<i>⚠️ ${escapeHtml(p.safetyWarning)}</i>\n`
            );
          }
          kb.text(dict.btnCreateProduct, 'nav:create').row().text(dict.btnBackToMenu, 'nav:home');
          await sendOrEdit(ctx, lines.join('\n'), kb, true);
          return;
        }

        if (data === 'nav:my_orders') {
          await showMyOrders(ctx, true);
          return;
        }

        if (data === 'nav:create') {
          const existing = await DraftConfiguration.findOne({ telegramId, status: 'active' }).sort({
            updatedAt: -1,
          });
          if (existing && existing.productId) {
            const product = await Product.findById(existing.productId);
            if (product) {
              const kb = new InlineKeyboard()
                .text(dict.btnContinueDraft, 'draft:resume')
                .row()
                .text(dict.btnNewDraft, 'draft:new')
                .row()
                .text(dict.btnBackToMenu, 'nav:home');
              const prompt = `${dict.draftPromptTitle}\n\n${dict.draftPromptBody(
                escapeHtml(product.name),
                existing.calculatedPrice
              )}`;
              await sendOrEdit(ctx, prompt, kb, true);
              return;
            }
          }
          const draft = await startFreshDraft(customer._id, telegramId);
          await renderDraftStep(ctx, draft, true);
          return;
        }

        if (data === 'draft:new') {
          const draft = await startFreshDraft(customer._id, telegramId);
          await renderDraftStep(ctx, draft, true);
          return;
        }

        if (data === 'draft:resume') {
          const draft = await getOrCreateActiveDraft(customer._id, telegramId);
          await renderDraftStep(ctx, draft, true);
          return;
        }

        // Mock payment test callbacks (only effective when PAYMENT_PROVIDER=mock)
        if (data.startsWith('mockpay:')) {
          const [, action, invoiceId] = data.split(':');
          const payment = await Payment.findOne({ providerInvoiceId: invoiceId });
          if (!payment || payment.provider !== 'mock') {
            await ctx.reply('Тестовий платіж не знайдено або режим mock вимкнено.');
            return;
          }
          await processPaymentWebhook({
            invoiceId,
            status: action === 'ok' ? 'success' : 'failure',
            amount: Math.round(payment.amount * 100),
            ccy: 980,
          });
          return;
        }

        if (data.startsWith('order:pay:')) {
          const orderId = data.replace('order:pay:', '');
          const order = await Order.findOne({ _id: orderId, telegramId });
          if (!order) {
            await ctx.reply('Замовлення не знайдено.');
            return;
          }
          if (order.paymentStatus === 'paid') {
            await ctx.reply(`Замовлення #${order.orderNumber} вже оплачено!`);
            return;
          }
          const payment = await createPaymentSessionForOrder(order);
          await sendPaymentPrompt(ctx, order.orderNumber, order.totalPrice, payment.paymentUrl!, payment.provider === 'mock' ? payment.providerInvoiceId : undefined);
          return;
        }

        const draft = await getOrCreateActiveDraft(customer._id, telegramId);

        if (data.startsWith('budget:')) {
          const budgetId = data.replace('budget:', '');
          await selectBudget(draft, budgetId);
          await renderDraftStep(ctx, draft, true);
          return;
        }

        if (data === 'step:back_to_budget') {
          draft.currentPhase = 'budget';
          await draft.save();
          await renderDraftStep(ctx, draft, true);
          return;
        }

        if (data.startsWith('product:')) {
          const productId = data.replace('product:', '');
          await selectProduct(draft, productId);
          await renderDraftStep(ctx, draft, true);
          return;
        }

        if (data.startsWith('opt:pick:')) {
          const [, , stepKey, optionId] = data.split(':');
          const result = await applySingleChoice(draft, stepKey, optionId, false);
          if (result.needsBudgetOverride) {
            await showBudgetOverridePrompt(ctx, result.needsBudgetOverride);
            return;
          }
          await renderDraftStep(ctx, result.draft, true);
          return;
        }

        if (data.startsWith('opt:toggle:')) {
          const [, , stepKey, optionId] = data.split(':');
          const result = await toggleMultiChoice(draft, stepKey, optionId, false);
          if (result.needsBudgetOverride) {
            await showBudgetOverridePrompt(ctx, result.needsBudgetOverride);
            return;
          }
          await renderDraftStep(ctx, result.draft, true);
          return;
        }

        if (data === 'budget_override:confirm') {
          const pending = draft.pendingBudgetOverride;
          if (!pending) {
            await renderDraftStep(ctx, draft, true);
            return;
          }
          if (pending.optionId.startsWith('TEXT:')) {
            const textVal = pending.optionId.slice(5);
            const res = await applyTextSelection(draft, pending.stepKey, textVal, true);
            await renderDraftStep(ctx, res.draft, true);
            return;
          }
          const steps = draft.productId ? await getApplicableStepsForProduct(draft.productId) : [];
          const step = steps.find((s) => s.key === pending.stepKey);
          if (step?.stepType === 'multi_choice') {
            const res = await toggleMultiChoice(draft, pending.stepKey, pending.optionId, true);
            await renderDraftStep(ctx, res.draft, true);
          } else {
            const res = await applySingleChoice(draft, pending.stepKey, pending.optionId, true);
            await renderDraftStep(ctx, res.draft, true);
          }
          return;
        }

        if (data === 'budget_override:cancel') {
          draft.pendingBudgetOverride = undefined;
          await draft.save();
          await renderDraftStep(ctx, draft, true);
          return;
        }

        if (data === 'step:multi_done') {
          const res = await confirmMultiChoiceStep(draft);
          await renderDraftStep(ctx, res.draft, true);
          return;
        }

        if (data.startsWith('step:skip:')) {
          const stepKey = data.replace('step:skip:', '');
          const res = await skipStep(draft, stepKey);
          await renderDraftStep(ctx, res.draft, true);
          return;
        }

        if (data === 'step:finish_early') {
          const updated = await finishEarlyWithDefaults(draft);
          await renderDraftStep(ctx, updated, true);
          return;
        }

        if (data === 'step:back') {
          if (draft.currentStepIndex > 0) {
            draft.currentStepIndex -= 1;
            draft.currentPhase = 'configuring';
          } else {
            draft.currentPhase = 'product';
          }
          draft.awaitingTextForStepKey = undefined;
          await draft.save();
          await renderDraftStep(ctx, draft, true);
          return;
        }

        if (data === 'summary:show') {
          draft.currentPhase = 'summary';
          draft.editingReturnToSummary = false;
          draft.awaitingTextForStepKey = undefined;
          await draft.save();
          await renderDraftStep(ctx, draft, true);
          return;
        }

        if (data === 'summary:edit') {
          draft.currentPhase = 'edit_menu';
          await draft.save();
          await renderDraftStep(ctx, draft, true);
          return;
        }

        if (data === 'edit:product') {
          draft.currentPhase = 'product';
          draft.editingReturnToSummary = false;
          await draft.save();
          await renderDraftStep(ctx, draft, true);
          return;
        }

        if (data.startsWith('edit:step:')) {
          const idx = Number(data.replace('edit:step:', ''));
          draft.currentPhase = 'configuring';
          draft.currentStepIndex = Number.isFinite(idx) ? idx : 0;
          draft.editingReturnToSummary = true;
          await draft.save();
          await renderDraftStep(ctx, draft, true);
          return;
        }

        if (data === 'summary:confirm') {
          await validateDraftReadyForCheckout(draft);
          draft.currentPhase = 'checkout_adult';
          await draft.save();
          const kb = new InlineKeyboard()
            .text(dict.btnConfirmAdult, 'checkout:adult_ok')
            .row()
            .text(dict.btnBackToSummary, 'summary:show');
          await sendOrEdit(ctx, dict.adultCheckText, kb, true);
          return;
        }

        if (data === 'checkout:adult_ok') {
          draft.checkoutData = { ...draft.checkoutData, isAdultConfirmed: true };
          draft.currentPhase = 'checkout_name';
          await draft.save();

          const fullName = [ctx.from?.first_name, ctx.from?.last_name].filter(Boolean).join(' ').trim();
          const kb = new InlineKeyboard();
          if (fullName.length >= 2) {
            kb.text(dict.btnUseProfileName(fullName), 'checkout:use_profile_name').row();
          }
          kb.text(dict.btnBackToSummary, 'summary:show');
          await sendOrEdit(ctx, dict.askFirstLastName, kb, true);
          return;
        }

        if (data === 'checkout:use_profile_name') {
          const firstName = ctx.from?.first_name?.trim() || 'Клієнт';
          const lastName = ctx.from?.last_name?.trim() || '-';
          draft.checkoutData = { ...draft.checkoutData, firstName, lastName };
          draft.currentPhase = 'checkout_phone';
          await draft.save();
          await askPhonePrompt(ctx, draft);
          return;
        }

        if (data.startsWith('delivery:')) {
          const methodMap: Record<string, string> = {
            np_branch: 'Нова Пошта (відділення)',
            np_locker: 'Нова Пошта (поштомат)',
            np_courier: 'Нова Пошта (курʼєр)',
            ukrposhta: 'Укрпошта',
          };
          const code = data.replace('delivery:', '');
          const method = methodMap[code];
          if (!method) return;
          draft.checkoutData = { ...draft.checkoutData, deliveryMethod: method };
          draft.currentPhase = 'checkout_city';
          await draft.save();
          await sendOrEdit(ctx, dict.askCity, new InlineKeyboard().text(dict.btnBackToSummary, 'summary:show'), true);
          return;
        }

        if (data === 'checkout:skip_notes') {
          draft.checkoutData = { ...draft.checkoutData, deliveryNotes: '' };
          draft.currentPhase = 'checkout_review';
          await draft.save();
          await showCheckoutReview(ctx, draft, true);
          return;
        }

        if (data === 'checkout:pay') {
          // Idempotency key ties to draft ID so double-clicking creates only 1 order
          const idempotencyKey = `draft:${draft._id.toString()}`;
          const { order } = await createOrderFromDraft(draft, idempotencyKey);
          try {
            const payment = await createPaymentSessionForOrder(order);
            await sendPaymentPrompt(
              ctx,
              order.orderNumber,
              order.totalPrice,
              payment.paymentUrl!,
              payment.provider === 'mock' ? payment.providerInvoiceId : undefined
            );
          } catch (payErr) {
            logger.error({ payErr, orderNumber: order.orderNumber }, 'Payment session creation failed');
            const kb = new InlineKeyboard()
              .text(`💳 Повторити оплату #${order.orderNumber}`, `order:pay:${order._id}`)
              .row()
              .text(dict.btnMyOrders, 'nav:my_orders');
            await ctx.reply(
              `⚠️ Замовлення <b>#${order.orderNumber}</b> створено, але не вдалося згенерувати посилання на оплату. Спробуйте ще раз або відкрийте «Мої замовлення».`,
              { parse_mode: 'HTML', reply_markup: kb }
            );
          }
          return;
        }
      } catch (err) {
        logger.error({ err, data, telegramId }, 'Callback handler failed');
        await ctx.reply(dict.errorGeneric);
      }
    });
  });

  // Handle contact sharing for phone number
  bot.on('message:contact', async (ctx) => {
    const telegramId = ctx.from?.id;
    if (!telegramId) return;

    await withUserLock(telegramId, async () => {
      const customer = await ensureCustomer(ctx);
      const draft = await getOrCreateActiveDraft(customer._id, telegramId);
      if (draft.currentPhase !== 'checkout_phone') return;

      const phone = normalizeUkrainianPhone(ctx.message.contact.phone_number) || ctx.message.contact.phone_number;
      draft.checkoutData = { ...draft.checkoutData, phone };
      customer.phone = phone;
      await customer.save();

      draft.currentPhase = 'checkout_delivery_method';
      await draft.save();
      await ctx.reply('✅ Номер збережено!', { reply_markup: { remove_keyboard: true } });
      await askDeliveryMethodPrompt(ctx, false);
    });
  });

  // Handle text messages (personalization input, checkout fields)
  bot.on('message:text', async (ctx) => {
    const telegramId = ctx.from?.id;
    if (!telegramId) return;
    if (ctx.message.text.startsWith('/')) return;

    await withUserLock(telegramId, async () => {
      const customer = await ensureCustomer(ctx);
      const draft = await DraftConfiguration.findOne({ telegramId, status: 'active' }).sort({
        updatedAt: -1,
      });
      if (!draft) {
        await showWelcomeScreen(ctx, false);
        return;
      }

      const text = ctx.message.text.trim();

      if (draft.currentPhase === 'configuring' && draft.awaitingTextForStepKey) {
        try {
          const res = await applyTextSelection(draft, draft.awaitingTextForStepKey, text, false);
          if (res.needsBudgetOverride) {
            await showBudgetOverridePrompt(ctx, res.needsBudgetOverride, false);
            return;
          }
          await renderDraftStep(ctx, res.draft, false);
        } catch (err) {
          if (err instanceof Error && err.message.startsWith('TEXT_TOO_LONG:')) {
            const max = err.message.split(':')[1];
            await ctx.reply(`❌ Напис занадто довгий. Максимум ${max} символів. Спробуйте коротше:`);
            return;
          }
          throw err;
        }
        return;
      }

      if (draft.currentPhase === 'checkout_name') {
        const parts = text.split(/\s+/).filter(Boolean);
        if (parts.length < 2) {
          await ctx.reply('❌ Будь ласка, введіть і імʼя, і прізвище (два слова):');
          return;
        }
        const firstName = parts[0];
        const lastName = parts.slice(1).join(' ');
        draft.checkoutData = { ...draft.checkoutData, firstName, lastName };
        customer.firstName = firstName;
        customer.lastName = lastName;
        await customer.save();

        draft.currentPhase = 'checkout_phone';
        await draft.save();
        await askPhonePrompt(ctx, draft);
        return;
      }

      if (draft.currentPhase === 'checkout_phone') {
        const normalized = normalizeUkrainianPhone(text);
        if (!normalized) {
          await ctx.reply(dict.invalidPhone);
          return;
        }
        draft.checkoutData = { ...draft.checkoutData, phone: normalized };
        customer.phone = normalized;
        await customer.save();

        draft.currentPhase = 'checkout_delivery_method';
        await draft.save();
        await ctx.reply('✅ Номер телефону збережено.', { reply_markup: { remove_keyboard: true } });
        await askDeliveryMethodPrompt(ctx, false);
        return;
      }

      if (draft.currentPhase === 'checkout_city') {
        if (text.length < 2) {
          await ctx.reply('❌ Введіть коректну назву населеного пункту:');
          return;
        }
        draft.checkoutData = { ...draft.checkoutData, city: text };
        draft.currentPhase = 'checkout_address';
        await draft.save();
        await ctx.reply(dict.askAddressOrLocker, { parse_mode: 'HTML' });
        return;
      }

      if (draft.currentPhase === 'checkout_address') {
        if (text.length < 1) {
          await ctx.reply('❌ Введіть відділення, поштомат або адресу:');
          return;
        }
        draft.checkoutData = { ...draft.checkoutData, addressOrLocker: text };
        draft.currentPhase = 'checkout_notes';
        await draft.save();
        const kb = new InlineKeyboard().text(dict.btnSkip, 'checkout:skip_notes');
        await ctx.reply(dict.askDeliveryNotes, { parse_mode: 'HTML', reply_markup: kb });
        return;
      }

      if (draft.currentPhase === 'checkout_notes') {
        draft.checkoutData = { ...draft.checkoutData, deliveryNotes: text };
        draft.currentPhase = 'checkout_review';
        await draft.save();
        await showCheckoutReview(ctx, draft, false);
        return;
      }
    });
  });

  return bot;
}

async function showBudgetOverridePrompt(
  ctx: Context,
  info: { optionName: string; projectedPrice: number; budgetLimit: number },
  edit = true
): Promise<void> {
  const dict = t('uk');
  const kb = new InlineKeyboard()
    .text(dict.btnApproveBudgetOverride, 'budget_override:confirm')
    .row()
    .text(dict.btnKeepWithinBudget, 'budget_override:cancel');
  await sendOrEdit(
    ctx,
    dict.budgetExceedWarning(escapeHtml(info.optionName), info.projectedPrice, info.budgetLimit),
    kb,
    edit
  );
}

async function askPhonePrompt(ctx: any, draft: IDraftConfiguration): Promise<void> {
  const dict = t('uk');
  const replyKb = new Keyboard().requestContact(dict.btnSharePhone).oneTime().resized();
  await ctx.reply(dict.askPhone, { parse_mode: 'HTML', reply_markup: replyKb });
  void draft;
}

async function askDeliveryMethodPrompt(ctx: any, edit: boolean): Promise<void> {
  const dict = t('uk');
  const kb = new InlineKeyboard()
    .text('📦 Нова Пошта (відділення)', 'delivery:np_branch')
    .row()
    .text('📮 Нова Пошта (поштомат)', 'delivery:np_locker')
    .row()
    .text('🚚 Нова Пошта (курʼєр)', 'delivery:np_courier')
    .row()
    .text('✉️ Укрпошта', 'delivery:ukrposhta');
  await sendOrEdit(ctx, dict.askDeliveryMethod, kb, edit);
}

async function showCheckoutReview(ctx: any, draft: IDraftConfiguration, edit: boolean): Promise<void> {
  const dict = t('uk');
  const product = await Product.findById(draft.productId);
  if (!product) return;

  const summary = formatDraftSummaryHtml(draft, product);
  const c = draft.checkoutData;
  const text =
    `${dict.checkoutReviewTitle}\n\n` +
    `${summary}\n\n` +
    `👤 <b>Отримувач:</b> ${escapeHtml(c.firstName || '')} ${escapeHtml(c.lastName || '')}\n` +
    `📱 <b>Телефон:</b> ${escapeHtml(c.phone || '')}\n` +
    `🚚 <b>Доставка:</b> ${escapeHtml(c.deliveryMethod || '')}, ${escapeHtml(c.city || '')}, ${escapeHtml(c.addressOrLocker || '')}` +
    (c.deliveryNotes ? `\n📝 <b>Коментар:</b> ${escapeHtml(c.deliveryNotes)}` : '');

  const kb = new InlineKeyboard()
    .text(dict.btnPayOnline, 'checkout:pay')
    .row()
    .text(dict.btnBackToSummary, 'summary:show');

  await sendOrEdit(ctx, text, kb, edit);
}

async function sendPaymentPrompt(
  ctx: any,
  orderNumber: number,
  amount: number,
  paymentUrl: string,
  mockInvoiceId?: string
): Promise<void> {
  const dict = t('uk');
  const kb = new InlineKeyboard().url(dict.btnOpenPayment, paymentUrl);
  if (mockInvoiceId) {
    kb.row()
      .text(dict.btnMockPaySuccess, `mockpay:ok:${mockInvoiceId}`)
      .row()
      .text(dict.btnMockPayFail, `mockpay:fail:${mockInvoiceId}`);
  }
  kb.row().text(dict.btnMyOrders, 'nav:my_orders').text(dict.btnBackToMenu, 'nav:home');

  await ctx.reply(dict.paymentCreated(orderNumber, amount), {
    parse_mode: 'HTML',
    reply_markup: kb,
  });
}

async function showMyOrders(ctx: any, edit: boolean): Promise<void> {
  const dict = t('uk');
  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  const orders = await Order.find({ telegramId }).sort({ createdAt: -1 }).limit(10);
  if (orders.length === 0) {
    const kb = new InlineKeyboard()
      .text(dict.btnCreateProduct, 'nav:create')
      .row()
      .text(dict.btnBackToMenu, 'nav:home');
    await sendOrEdit(ctx, dict.noOrdersYet, kb, edit);
    return;
  }

  const lines = [dict.myOrdersTitle];
  const kb = new InlineKeyboard();
  for (const o of orders) {
    const payLabel = dict.paymentStatusLabels[o.paymentStatus] || o.paymentStatus;
    const statusLabel = dict.orderStatusLabels[o.orderStatus] || o.orderStatus;
    lines.push(
      `🔹 <b>Замовлення #${o.orderNumber}</b> — ${escapeHtml(o.productSnapshot.name)}\n` +
        `   Сума: <b>${o.totalPrice} ₴</b> | Оплата: ${payLabel}\n` +
        `   Статус: <b>${statusLabel}</b>\n`
    );
    if (o.paymentStatus === 'pending' || o.paymentStatus === 'failed') {
      kb.text(`💳 Сплатити #${o.orderNumber}`, `order:pay:${o._id}`).row();
    }
  }
  kb.text(dict.btnCreateProduct, 'nav:create').text(dict.btnBackToMenu, 'nav:home');
  await sendOrEdit(ctx, lines.join('\n'), kb, edit);
}
