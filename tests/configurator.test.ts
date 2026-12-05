import { describe, expect, it } from 'vitest';
import { BudgetTier, Customer, CustomizationOption, Product } from '../src/db/models/index.js';
import {
  applySingleChoice,
  applyTextSelection,
  confirmMultiChoiceStep,
  finishEarlyWithDefaults,
  getAvailableProductsForBudget,
  selectBudget,
  selectProduct,
  skipStep,
  startFreshDraft,
  toggleMultiChoice,
} from '../src/services/configuratorService.js';
import { createOrderFromDraft } from '../src/services/orderService.js';
import './setup.js';

describe('Configurator, Pricing & Budget Engine', () => {
  it('filters products by budget and calculates server-side prices accurately', async () => {
    const customer = await Customer.create({ telegramId: 1001, firstName: 'Олена' });
    const smallBudget = await BudgetTier.findOne({ maxPrice: 249 });
    expect(smallBudget).toBeTruthy();

    const productsForSmall = await getAvailableProductsForBudget(smallBudget!._id.toString());
    // Slime Cake (249 basePrice, allowedBudgetIds excludes 249 tier in seed) should not be included
    expect(productsForSmall.some((p) => p.slug === 'slime-cake')).toBe(false);
    expect(productsForSmall.some((p) => p.slug === 'slime-donut')).toBe(true);

    let draft = await startFreshDraft(customer._id, 1001);
    draft = await selectBudget(draft, smallBudget!._id.toString());

    const donut = await Product.findOne({ slug: 'slime-donut' });
    draft = await selectProduct(draft, donut!._id.toString());
    expect(draft.calculatedPrice).toBe(189);

    // Choose Matte texture (+15) -> 204 UAH
    const matte = await CustomizationOption.findOne({ stepKey: 'texture', name: /Матова/ });
    const res1 = await applySingleChoice(draft, 'texture', matte!._id.toString());
    expect(res1.needsBudgetOverride).toBeUndefined();
    expect(res1.draft.calculatedPrice).toBe(204);

    // Choose Pink color (+0) -> 204 UAH
    const pink = await CustomizationOption.findOne({ stepKey: 'color', name: 'Рожевий' });
    const res2 = await applySingleChoice(res1.draft, 'color', pink!._id.toString());
    expect(res2.draft.calculatedPrice).toBe(204);

    // Skip optional scent
    const res3 = await skipStep(res2.draft, 'scent');
    expect(res3.draft.calculatedPrice).toBe(204);

    // Toggle two decorations (+15 + 25 = +40) -> 244 UAH (within 249)
    const sprinkles = await CustomizationOption.findOne({ stepKey: 'decorations', name: /посипка/i });
    const charms = await CustomizationOption.findOne({ stepKey: 'decorations', name: /фігурки/i });
    const dec1 = await toggleMultiChoice(res3.draft, 'decorations', sprinkles!._id.toString());
    const dec2 = await toggleMultiChoice(dec1.draft, 'decorations', charms!._id.toString());
    const decDone = await confirmMultiChoiceStep(dec2.draft);
    expect(decDone.draft.calculatedPrice).toBe(244);

    // Gift packaging (+40) -> 284 UAH -> exceeds 249 UAH budget!
    const giftPkg = await CustomizationOption.findOne({ stepKey: 'packaging', name: /Подарункове/ });
    const overBudget = await applySingleChoice(decDone.draft, 'packaging', giftPkg!._id.toString(), false);
    expect(overBudget.needsBudgetOverride).toBeDefined();
    expect(overBudget.needsBudgetOverride?.projectedPrice).toBe(284);
    expect(overBudget.needsBudgetOverride?.budgetLimit).toBe(249);

    // Confirm override -> applies gift packaging (+40) -> 284 UAH
    const overridden = await applySingleChoice(overBudget.draft, 'packaging', giftPkg!._id.toString(), true);
    expect(overridden.draft.budgetConfirmedOverride).toBe(true);
    expect(overridden.draft.calculatedPrice).toBe(284);

    // Personalization text (+20) -> 304 UAH
    const withText = await applyTextSelection(overridden.draft, 'personalization', 'Солодка мрія', true);
    expect(withText.draft.calculatedPrice).toBe(304);
    expect(withText.draft.currentPhase).toBe('summary');
  });

  it('fills mandatory defaults on finishEarlyWithDefaults and prevents duplicate orders', async () => {
    const customer = await Customer.create({ telegramId: 2002, firstName: 'Іван' });
    const budget = await BudgetTier.findOne({ maxPrice: 349 });
    const pizza = await Product.findOne({ slug: 'slime-pizza' });

    let draft = await startFreshDraft(customer._id, 2002);
    draft = await selectBudget(draft, budget!._id.toString());
    draft = await selectProduct(draft, pizza!._id.toString());

    const finished = await finishEarlyWithDefaults(draft);
    expect(finished.currentPhase).toBe('summary');
    expect(finished.calculatedPrice).toBe(199); // All default required steps have 0 additionalPrice

    finished.checkoutData = {
      isAdultConfirmed: true,
      firstName: 'Іван',
      lastName: 'Петренко',
      phone: '+380671234567',
      deliveryMethod: 'Нова Пошта (відділення)',
      city: 'Київ',
      addressOrLocker: 'Відділення №12',
    };
    await finished.save();

    const first = await createOrderFromDraft(finished, `draft:${finished._id.toString()}`);
    expect(first.created).toBe(true);
    expect(first.order.totalPrice).toBe(199);
    expect(first.order.paymentStatus).toBe('pending');
    expect(first.order.orderStatus).toBe('awaiting_payment');

    // Second call with same idempotencyKey returns same order without creating duplicate
    const second = await createOrderFromDraft(finished, `draft:${finished._id.toString()}`);
    expect(second.created).toBe(false);
    expect(second.order.orderNumber).toBe(first.order.orderNumber);
  });
});
