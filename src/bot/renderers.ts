import { InlineKeyboard, type Context } from 'grammy';
import {
  Product,
  type IDraftConfiguration,
  type IProduct,
} from '../db/models/index.js';
import { t } from '../i18n/index.js';
import {
  getActiveBudgets,
  getApplicableStepsForProduct,
  getAvailableProductsForBudget,
  getOptionsForStep,
} from '../services/configuratorService.js';
import { escapeHtml } from './helpers.js';

export function buildWelcomeKeyboard(): InlineKeyboard {
  const dict = t('uk');
  return new InlineKeyboard()
    .text(dict.btnCreateProduct, 'nav:create')
    .row()
    .text(dict.btnHowItWorks, 'nav:how_it_works')
    .text(dict.btnGallery, 'nav:gallery')
    .row()
    .text(dict.btnMyOrders, 'nav:my_orders')
    .text(dict.btnSupport, 'nav:support');
}

export async function showWelcomeScreen(ctx: Context, edit = false): Promise<void> {
  const dict = t('uk');
  const text = `<b>${dict.welcomeTitle}</b>\n\n${dict.welcomeBody}`;
  const kb = buildWelcomeKeyboard();

  if (edit && ctx.callbackQuery?.message) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
      return;
    } catch {
      // Fallback to new message if message had photo or unchanged
    }
  }
  await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb });
}

export async function renderDraftStep(ctx: Context, draft: IDraftConfiguration, edit = true): Promise<void> {
  const dict = t('uk');

  if (draft.currentPhase === 'budget') {
    const budgets = await getActiveBudgets();
    const kb = new InlineKeyboard();
    for (const b of budgets) {
      kb.text(`💰 ${b.label}`, `budget:${b._id}`).row();
    }
    kb.text(dict.btnBackToMenu, 'nav:home');

    const text = dict.stepBudgetTitle;
    if (edit && ctx.callbackQuery?.message) {
      await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() =>
        ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb })
      );
    } else {
      await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb });
    }
    return;
  }

  if (draft.currentPhase === 'product') {
    const products = await getAvailableProductsForBudget(draft.budgetTierId?.toString());
    const kb = new InlineKeyboard();

    if (products.length === 0) {
      kb.text('⬅️ Обрати більший бюджет', 'step:back_to_budget').row();
      const emptyText =
        '😔 На жаль, для обраного бюджету зараз немає доступних базових продуктів. Оберіть інший бюджет:';
      await sendOrEdit(ctx, emptyText, kb, edit);
      return;
    }

    const lines = [dict.stepProductTitle(draft.budgetLabel || 'Будь-який'), ''];
    for (const p of products) {
      lines.push(`• <b>${escapeHtml(p.name)}</b> — від <b>${p.basePrice} ₴</b>\n  <i>${escapeHtml(p.description)}</i>`);
      kb.text(`${p.name} — ${p.basePrice} ₴`, `product:${p._id}`).row();
    }
    kb.text(dict.btnBack, 'step:back_to_budget').text(dict.btnBackToMenu, 'nav:home');
    await sendOrEdit(ctx, lines.join('\n'), kb, edit);
    return;
  }

  if (draft.currentPhase === 'configuring') {
    if (!draft.productId) {
      draft.currentPhase = 'product';
      await draft.save();
      await renderDraftStep(ctx, draft, edit);
      return;
    }

    const [product, steps] = await Promise.all([
      Product.findById(draft.productId),
      getApplicableStepsForProduct(draft.productId),
    ]);

    if (!product) {
      draft.currentPhase = 'product';
      await draft.save();
      await renderDraftStep(ctx, draft, edit);
      return;
    }

    const step = steps[draft.currentStepIndex];
    if (!step) {
      draft.currentPhase = 'summary';
      await draft.save();
      await renderDraftStep(ctx, draft, edit);
      return;
    }

    const totalSteps = steps.length + 2; // Budget + Product + Dynamic Steps
    const currentDisplayStep = draft.currentStepIndex + 3;

    const lines: string[] = [
      `🎨 <b>Крок ${currentDisplayStep} з ${totalSteps} — ${escapeHtml(step.title)}</b>`,
      `Продукт: <b>${escapeHtml(product.name)}</b>`,
      `Поточна вартість: <b>${draft.calculatedPrice} ₴</b>` +
        (draft.budgetLimit ? ` <i>(бюджет: до ${draft.budgetLimit} ₴)</i>` : ''),
      '',
      escapeHtml(step.promptText),
    ];

    const kb = new InlineKeyboard();

    if (step.stepType === 'text_input') {
      draft.awaitingTextForStepKey = step.key;
      await draft.save();
      const extraCost = step.additionalPriceForText
        ? `\n💵 Вартість опції: +${step.additionalPriceForText} ₴`
        : '';
      lines.push(`${extraCost}\n✏️ <i>Надішліть текст повідомленням у цей чат (до ${step.maxLength || 30} символів).</i>`);
    } else {
      draft.awaitingTextForStepKey = undefined;
      const optionsInfo = await getOptionsForStep(draft, step.key);
      const currentSelection = draft.selections.find((s) => s.stepKey === step.key);
      const selectedIds = new Set((currentSelection?.optionIds || []).map((id) => id.toString()));

      for (const { option, exceedsBudget } of optionsInfo) {
        const isSelected = selectedIds.has(option._id.toString());
        const prefix =
          step.stepType === 'multi_choice'
            ? isSelected
              ? '✅ '
              : '▫️ '
            : isSelected
              ? '🔘 '
              : '';
        const emoji = option.colorEmoji ? `${option.colorEmoji} ` : '';
        const priceTag = option.additionalPrice > 0 ? ` (+${option.additionalPrice} ₴)` : ' (вкл.)';
        const budgetLock = exceedsBudget ? ' 🔒' : '';

        if (option.description) {
          lines.push(`${emoji}<b>${escapeHtml(option.name)}</b> — ${escapeHtml(option.description)}`);
        }

        const cb =
          step.stepType === 'multi_choice'
            ? `opt:toggle:${step.key}:${option._id}`
            : `opt:pick:${step.key}:${option._id}`;
        kb.text(`${prefix}${emoji}${option.name}${priceTag}${budgetLock}`, cb).row();
      }

      if (step.stepType === 'multi_choice') {
        kb.text(dict.btnConfirmMulti, 'step:multi_done').row();
      }
    }

    if (step.isSkippable || !step.isRequired) {
      kb.text(dict.btnSkip, `step:skip:${step.key}`);
    }
    if (!draft.editingReturnToSummary) {
      kb.text(dict.btnFinishEarly, 'step:finish_early');
    }
    kb.row();
    kb.text(dict.btnBack, draft.editingReturnToSummary ? 'summary:show' : 'step:back');

    await sendOrEdit(ctx, lines.join('\n'), kb, edit);
    return;
  }

  if (draft.currentPhase === 'summary') {
    const product = draft.productId ? await Product.findById(draft.productId) : null;
    if (!product) {
      draft.currentPhase = 'product';
      await draft.save();
      await renderDraftStep(ctx, draft, edit);
      return;
    }

    const text = formatDraftSummaryHtml(draft, product);
    const kb = new InlineKeyboard()
      .text(dict.btnConfirmOrder, 'summary:confirm')
      .row()
      .text(dict.btnEditConfig, 'summary:edit')
      .text(dict.btnStartOver, 'draft:new')
      .row()
      .text(dict.btnBackToMenu, 'nav:home');

    await sendOrEdit(ctx, text, kb, edit);
    return;
  }

  if (draft.currentPhase === 'edit_menu') {
    const steps = draft.productId ? await getApplicableStepsForProduct(draft.productId) : [];
    const kb = new InlineKeyboard()
      .text('🍩 Тип десерту', 'edit:product')
      .row();
    for (let i = 0; i < steps.length; i++) {
      kb.text(`✏️ ${steps[i].title}`, `edit:step:${i}`).row();
    }
    kb.text(dict.btnBackToSummary, 'summary:show');
    await sendOrEdit(ctx, dict.editChooseStep, kb, edit);
    return;
  }
}

export function formatDraftSummaryHtml(draft: IDraftConfiguration, product: IProduct): string {
  const dict = t('uk');
  const lines = [
    dict.summaryTitle,
    '',
    `🍩 <b>Продукт:</b> ${escapeHtml(product.name)} (${product.basePrice} ₴)`,
    `💰 <b>Бюджет:</b> ${escapeHtml(draft.budgetLabel || 'Не обмежено')}`,
  ];

  for (const sel of draft.selections) {
    if (sel.skipped) {
      lines.push(`• <b>${escapeHtml(sel.stepTitle)}:</b> <i>пропущено</i>`);
    } else if (sel.customText) {
      const priceSuffix = sel.priceDelta > 0 ? ` (+${sel.priceDelta} ₴)` : '';
      lines.push(`• <b>${escapeHtml(sel.stepTitle)}:</b> «${escapeHtml(sel.customText)}»${priceSuffix}`);
    } else if (sel.optionNames.length > 0) {
      const priceSuffix = sel.priceDelta > 0 ? ` (+${sel.priceDelta} ₴)` : '';
      lines.push(
        `• <b>${escapeHtml(sel.stepTitle)}:</b> ${sel.optionNames.map(escapeHtml).join(', ')}${priceSuffix}`
      );
    }
  }

  lines.push('');
  lines.push(`💵 <b>Разом: ${draft.calculatedPrice} ₴</b>`);
  if (product.safetyWarning) {
    lines.push(`\n⚠️ <i>${escapeHtml(product.safetyWarning)}</i>`);
  }
  return lines.join('\n');
}

export async function sendOrEdit(
  ctx: Context,
  text: string,
  kb: InlineKeyboard,
  edit: boolean
): Promise<void> {
  if (edit && ctx.callbackQuery?.message) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
      return;
    } catch {
      // Message not modified or cannot edit -> reply instead
    }
  }
  await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb });
}
