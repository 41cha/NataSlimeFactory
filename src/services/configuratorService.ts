import { Types } from 'mongoose';
import {
  BudgetTier,
  CustomizationOption,
  CustomizationStep,
  DraftConfiguration,
  Product,
  type IBudgetTier,
  type ICustomizationOption,
  type ICustomizationStep,
  type IDraftConfiguration,
  type IDraftSelection,
  type IProduct,
} from '../db/models/index.js';
import { computeProjectedTotal, recalculateDraftPrice } from './pricingService.js';

export interface OptionWithBudgetInfo {
  option: ICustomizationOption;
  projectedPrice: number;
  exceedsBudget: boolean;
}

export interface StepMutationResult {
  draft: IDraftConfiguration;
  needsBudgetOverride?: {
    optionName: string;
    projectedPrice: number;
    budgetLimit: number;
  };
  advancedToSummary?: boolean;
}

export async function getActiveBudgets(): Promise<IBudgetTier[]> {
  return BudgetTier.find({ isActive: true }).sort({ sortOrder: 1, maxPrice: 1 });
}

export async function getAvailableProductsForBudget(budgetTierId?: string): Promise<IProduct[]> {
  const products = await Product.find({ isActive: true }).sort({ sortOrder: 1, basePrice: 1 });
  if (!budgetTierId) return products;

  const budget = await BudgetTier.findById(budgetTierId);
  if (!budget) return products;

  return products.filter((p) => {
    const withinPrice = p.basePrice <= budget.maxPrice;
    const allowedByList =
      p.allowedBudgetIds.length === 0 ||
      p.allowedBudgetIds.some((id) => id.toString() === budget._id.toString());
    return withinPrice && allowedByList;
  });
}

export async function getApplicableStepsForProduct(
  productId: Types.ObjectId | string
): Promise<ICustomizationStep[]> {
  const steps = await CustomizationStep.find({ isActive: true }).sort({ sortOrder: 1 });
  const pidStr = productId.toString();
  return steps.filter(
    (s) => s.productIds.length === 0 || s.productIds.some((id) => id.toString() === pidStr)
  );
}

export async function getOptionsForStep(
  draft: IDraftConfiguration,
  stepKey: string
): Promise<OptionWithBudgetInfo[]> {
  if (!draft.productId) return [];
  const pidStr = draft.productId.toString();
  const product = await Product.findById(draft.productId);
  if (!product) return [];

  const options = await CustomizationOption.find({ stepKey, isActive: true }).sort({
    sortOrder: 1,
    additionalPrice: 1,
  });

  const filtered = options.filter((opt) => {
    const productOk =
      opt.productIds.length === 0 || opt.productIds.some((id) => id.toString() === pidStr);
    if (!productOk) return false;
    if (draft.budgetLimit && opt.minBudget && draft.budgetLimit < opt.minBudget) return false;
    if (draft.budgetLimit && opt.maxBudget && draft.budgetLimit > opt.maxBudget) return false;
    return true;
  });

  return filtered.map((opt) => {
    const projectedPrice = computeProjectedTotal(
      product.basePrice,
      draft.selections,
      stepKey,
      opt.additionalPrice
    );
    const exceedsBudget = Boolean(
      draft.budgetLimit && !draft.budgetConfirmedOverride && projectedPrice > draft.budgetLimit
    );
    return {
      option: opt,
      projectedPrice,
      exceedsBudget,
    };
  });
}

export async function getOrCreateActiveDraft(
  customerId: Types.ObjectId,
  telegramId: number
): Promise<IDraftConfiguration> {
  const existing = await DraftConfiguration.findOne({ telegramId, status: 'active' }).sort({
    updatedAt: -1,
  });
  if (existing) return existing;

  return DraftConfiguration.create({
    customerId,
    telegramId,
    currentPhase: 'budget',
    currentStepIndex: 0,
    selections: [],
    calculatedPrice: 0,
    budgetConfirmedOverride: false,
    status: 'active',
  });
}

export async function startFreshDraft(
  customerId: Types.ObjectId,
  telegramId: number
): Promise<IDraftConfiguration> {
  await DraftConfiguration.updateMany(
    { telegramId, status: 'active' },
    { $set: { status: 'discarded' } }
  );

  return DraftConfiguration.create({
    customerId,
    telegramId,
    currentPhase: 'budget',
    currentStepIndex: 0,
    selections: [],
    calculatedPrice: 0,
    budgetConfirmedOverride: false,
    status: 'active',
  });
}

export async function selectBudget(
  draft: IDraftConfiguration,
  budgetTierId: string
): Promise<IDraftConfiguration> {
  const budget = await BudgetTier.findById(budgetTierId);
  if (!budget || !budget.isActive) {
    throw new Error('Budget tier not found or inactive');
  }

  draft.budgetTierId = budget._id;
  draft.budgetLabel = budget.label;
  draft.budgetLimit = budget.maxPrice;
  draft.budgetConfirmedOverride = false;
  draft.currentPhase = 'product';
  await draft.save();
  return draft;
}

export async function selectProduct(
  draft: IDraftConfiguration,
  productId: string
): Promise<IDraftConfiguration> {
  const product = await Product.findById(productId);
  if (!product || !product.isActive) {
    throw new Error('Product not found or inactive');
  }

  draft.productId = product._id;
  draft.selections = [];
  draft.calculatedPrice = product.basePrice;
  draft.currentStepIndex = 0;
  draft.editingReturnToSummary = false;
  draft.pendingBudgetOverride = undefined;

  const steps = await getApplicableStepsForProduct(product._id);
  draft.currentPhase = steps.length > 0 ? 'configuring' : 'summary';
  await draft.save();
  return draft;
}

function upsertSelection(selections: IDraftSelection[], next: IDraftSelection): IDraftSelection[] {
  const idx = selections.findIndex((s) => s.stepKey === next.stepKey);
  if (idx === -1) return [...selections, next];
  const copy = [...selections];
  copy[idx] = next;
  return copy;
}

async function advanceAfterStep(draft: IDraftConfiguration): Promise<boolean> {
  if (!draft.productId) return false;
  const steps = await getApplicableStepsForProduct(draft.productId);
  if (draft.editingReturnToSummary || draft.currentStepIndex + 1 >= steps.length) {
    draft.currentPhase = 'summary';
    draft.editingReturnToSummary = false;
    return true;
  }
  draft.currentStepIndex += 1;
  draft.currentPhase = 'configuring';
  return false;
}

export async function applySingleChoice(
  draft: IDraftConfiguration,
  stepKey: string,
  optionId: string,
  forceOverride = false
): Promise<StepMutationResult> {
  if (!draft.productId) throw new Error('Product must be selected first');
  const [product, step, option] = await Promise.all([
    Product.findById(draft.productId),
    CustomizationStep.findOne({ key: stepKey, isActive: true }),
    CustomizationOption.findOne({ _id: optionId, stepKey, isActive: true }),
  ]);

  if (!product || !step || !option) {
    throw new Error('Invalid step or option');
  }

  const projectedPrice = computeProjectedTotal(
    product.basePrice,
    draft.selections,
    stepKey,
    option.additionalPrice
  );

  if (
    draft.budgetLimit &&
    !draft.budgetConfirmedOverride &&
    !forceOverride &&
    projectedPrice > draft.budgetLimit
  ) {
    draft.pendingBudgetOverride = {
      stepKey,
      optionId,
      projectedPrice,
    };
    await draft.save();
    return {
      draft,
      needsBudgetOverride: {
        optionName: option.name,
        projectedPrice,
        budgetLimit: draft.budgetLimit,
      },
    };
  }

  if (forceOverride) {
    draft.budgetConfirmedOverride = true;
  }
  draft.pendingBudgetOverride = undefined;

  draft.selections = upsertSelection(draft.selections, {
    stepKey: step.key,
    stepTitle: step.title,
    optionIds: [option._id],
    optionNames: [option.name],
    skipped: false,
    priceDelta: option.additionalPrice,
  });

  const recalc = await recalculateDraftPrice(draft);
  draft.selections = recalc.selections;
  draft.calculatedPrice = recalc.totalPrice;

  const advancedToSummary = await advanceAfterStep(draft);
  await draft.save();
  return { draft, advancedToSummary };
}

export async function toggleMultiChoice(
  draft: IDraftConfiguration,
  stepKey: string,
  optionId: string,
  forceOverride = false
): Promise<StepMutationResult> {
  if (!draft.productId) throw new Error('Product must be selected first');
  const [product, step, option] = await Promise.all([
    Product.findById(draft.productId),
    CustomizationStep.findOne({ key: stepKey, isActive: true }),
    CustomizationOption.findOne({ _id: optionId, stepKey, isActive: true }),
  ]);

  if (!product || !step || !option) {
    throw new Error('Invalid step or option');
  }

  const existing = draft.selections.find((s) => s.stepKey === stepKey);
  const currentIds = new Set((existing?.optionIds || []).map((id) => id.toString()));
  const removing = currentIds.has(optionId);

  if (removing) {
    currentIds.delete(optionId);
  } else {
    currentIds.add(optionId);
  }

  const selectedOptions = await CustomizationOption.find({
    _id: { $in: Array.from(currentIds) },
    stepKey,
    isActive: true,
  });
  const newDelta = selectedOptions.reduce((sum, o) => sum + o.additionalPrice, 0);
  const projectedPrice = computeProjectedTotal(
    product.basePrice,
    draft.selections,
    stepKey,
    newDelta
  );

  if (
    !removing &&
    draft.budgetLimit &&
    !draft.budgetConfirmedOverride &&
    !forceOverride &&
    projectedPrice > draft.budgetLimit
  ) {
    draft.pendingBudgetOverride = {
      stepKey,
      optionId,
      projectedPrice,
    };
    await draft.save();
    return {
      draft,
      needsBudgetOverride: {
        optionName: option.name,
        projectedPrice,
        budgetLimit: draft.budgetLimit,
      },
    };
  }

  if (forceOverride) {
    draft.budgetConfirmedOverride = true;
  }
  draft.pendingBudgetOverride = undefined;

  draft.selections = upsertSelection(draft.selections, {
    stepKey: step.key,
    stepTitle: step.title,
    optionIds: selectedOptions.map((o) => o._id),
    optionNames: selectedOptions.map((o) => o.name),
    skipped: selectedOptions.length === 0,
    priceDelta: newDelta,
  });

  const recalc = await recalculateDraftPrice(draft);
  draft.selections = recalc.selections;
  draft.calculatedPrice = recalc.totalPrice;
  await draft.save();
  return { draft };
}

export async function confirmMultiChoiceStep(draft: IDraftConfiguration): Promise<StepMutationResult> {
  await advanceAfterStep(draft);
  await draft.save();
  return { draft, advancedToSummary: draft.currentPhase === 'summary' };
}

export async function applyTextSelection(
  draft: IDraftConfiguration,
  stepKey: string,
  text: string,
  forceOverride = false
): Promise<StepMutationResult> {
  if (!draft.productId) throw new Error('Product must be selected first');
  const [product, step] = await Promise.all([
    Product.findById(draft.productId),
    CustomizationStep.findOne({ key: stepKey, isActive: true }),
  ]);

  if (!product || !step || step.stepType !== 'text_input') {
    throw new Error('Invalid text step');
  }

  const trimmed = text.trim();
  const maxLen = step.maxLength || 30;
  if (trimmed.length > maxLen) {
    throw new Error(`TEXT_TOO_LONG:${maxLen}`);
  }

  const delta = trimmed.length > 0 ? step.additionalPriceForText || 0 : 0;
  const projectedPrice = computeProjectedTotal(product.basePrice, draft.selections, stepKey, delta);

  if (
    delta > 0 &&
    draft.budgetLimit &&
    !draft.budgetConfirmedOverride &&
    !forceOverride &&
    projectedPrice > draft.budgetLimit
  ) {
    draft.pendingBudgetOverride = {
      stepKey,
      optionId: `TEXT:${trimmed}`,
      projectedPrice,
    };
    await draft.save();
    return {
      draft,
      needsBudgetOverride: {
        optionName: `${step.title}: "${trimmed}"`,
        projectedPrice,
        budgetLimit: draft.budgetLimit,
      },
    };
  }

  if (forceOverride) {
    draft.budgetConfirmedOverride = true;
  }
  draft.pendingBudgetOverride = undefined;
  draft.awaitingTextForStepKey = undefined;

  draft.selections = upsertSelection(draft.selections, {
    stepKey: step.key,
    stepTitle: step.title,
    optionIds: [],
    optionNames: [],
    customText: trimmed,
    skipped: trimmed.length === 0,
    priceDelta: delta,
  });

  const recalc = await recalculateDraftPrice(draft);
  draft.selections = recalc.selections;
  draft.calculatedPrice = recalc.totalPrice;

  const advancedToSummary = await advanceAfterStep(draft);
  await draft.save();
  return { draft, advancedToSummary };
}

export async function skipStep(
  draft: IDraftConfiguration,
  stepKey: string
): Promise<StepMutationResult> {
  const step = await CustomizationStep.findOne({ key: stepKey, isActive: true });
  if (!step) throw new Error('Step not found');
  if (!step.isSkippable && step.isRequired) {
    throw new Error('Cannot skip a mandatory step');
  }

  draft.awaitingTextForStepKey = undefined;
  draft.pendingBudgetOverride = undefined;
  draft.selections = upsertSelection(draft.selections, {
    stepKey: step.key,
    stepTitle: step.title,
    optionIds: [],
    optionNames: [],
    skipped: true,
    priceDelta: 0,
  });

  const recalc = await recalculateDraftPrice(draft);
  draft.selections = recalc.selections;
  draft.calculatedPrice = recalc.totalPrice;

  const advancedToSummary = await advanceAfterStep(draft);
  await draft.save();
  return { draft, advancedToSummary };
}

/**
 * Finishes configuration early by automatically filling any unselected mandatory
 * steps with their predefined default option (or cheapest active option),
 * then transitions to the summary screen for customer review.
 */
export async function finishEarlyWithDefaults(
  draft: IDraftConfiguration
): Promise<IDraftConfiguration> {
  if (!draft.productId) {
    throw new Error('Product must be selected before finishing configuration');
  }
  const steps = await getApplicableStepsForProduct(draft.productId);

  for (const step of steps) {
    const existing = draft.selections.find((s) => s.stepKey === step.key);
    const hasSelection =
      existing &&
      !existing.skipped &&
      (existing.optionIds.length > 0 || Boolean(existing.customText));

    if (hasSelection) continue;

    if (step.isRequired && step.stepType !== 'text_input') {
      const optionsInfo = await getOptionsForStep(draft, step.key);
      if (optionsInfo.length === 0) {
        throw new Error(`No active options available for required step: ${step.key}`);
      }
      const preferred =
        optionsInfo.find((o) => o.option.isDefault && !o.exceedsBudget) ||
        optionsInfo.find((o) => !o.exceedsBudget) ||
        optionsInfo.find((o) => o.option.isDefault) ||
        optionsInfo[0];

      draft.selections = upsertSelection(draft.selections, {
        stepKey: step.key,
        stepTitle: step.title,
        optionIds: [preferred.option._id],
        optionNames: [preferred.option.name],
        skipped: false,
        priceDelta: preferred.option.additionalPrice,
      });
    } else if (!existing) {
      draft.selections = upsertSelection(draft.selections, {
        stepKey: step.key,
        stepTitle: step.title,
        optionIds: [],
        optionNames: [],
        skipped: true,
        priceDelta: 0,
      });
    }
  }

  const recalc = await recalculateDraftPrice(draft);
  draft.selections = recalc.selections;
  draft.calculatedPrice = recalc.totalPrice;
  draft.currentPhase = 'summary';
  draft.editingReturnToSummary = false;
  draft.awaitingTextForStepKey = undefined;
  await draft.save();
  return draft;
}

export async function validateDraftReadyForCheckout(
  draft: IDraftConfiguration
): Promise<{ product: IProduct; selections: IDraftSelection[]; totalPrice: number }> {
  if (!draft.productId) {
    throw new Error('Product is not selected');
  }
  const steps = await getApplicableStepsForProduct(draft.productId);
  const recalc = await recalculateDraftPrice(draft);

  for (const step of steps) {
    if (!step.isRequired) continue;
    const sel = recalc.selections.find((s) => s.stepKey === step.key);
    const valid =
      sel && !sel.skipped && (sel.optionIds.length > 0 || Boolean(sel.customText?.trim()));
    if (!valid) {
      throw new Error(`Missing required step: ${step.title}`);
    }
  }

  draft.selections = recalc.selections;
  draft.calculatedPrice = recalc.totalPrice;
  await draft.save();

  return recalc;
}
