import {
  CustomizationOption,
  CustomizationStep,
  Product,
  type IDraftConfiguration,
  type IDraftSelection,
  type IProduct,
} from '../db/models/index.js';

export interface RecalculatedPriceResult {
  product: IProduct;
  selections: IDraftSelection[];
  totalPrice: number;
}

/**
 * Server-side price calculation from authoritative database records.
 * Never trusts client-supplied or previously cached selection prices.
 */
export async function recalculateDraftPrice(
  draft: IDraftConfiguration
): Promise<RecalculatedPriceResult> {
  if (!draft.productId) {
    throw new Error('Cannot calculate price without a selected product');
  }

  const product = await Product.findById(draft.productId);
  if (!product) {
    throw new Error('Selected product not found');
  }

  const [steps, allOptions] = await Promise.all([
    CustomizationStep.find({ isActive: true }),
    CustomizationOption.find({ isActive: true }),
  ]);

  const stepByKey = new Map(steps.map((s) => [s.key, s]));
  const optionById = new Map(allOptions.map((o) => [o._id.toString(), o]));

  let totalPrice = product.basePrice;
  const normalizedSelections: IDraftSelection[] = [];

  for (const sel of draft.selections) {
    const step = stepByKey.get(sel.stepKey);
    if (!step) continue;

    if (sel.skipped) {
      normalizedSelections.push({
        stepKey: step.key,
        stepTitle: step.title,
        optionIds: [],
        optionNames: [],
        skipped: true,
        priceDelta: 0,
      });
      continue;
    }

    if (step.stepType === 'text_input') {
      const hasText = Boolean(sel.customText && sel.customText.trim().length > 0);
      const priceDelta = hasText ? step.additionalPriceForText || 0 : 0;
      totalPrice += priceDelta;
      normalizedSelections.push({
        stepKey: step.key,
        stepTitle: step.title,
        optionIds: [],
        optionNames: [],
        customText: sel.customText?.trim(),
        skipped: !hasText,
        priceDelta,
      });
      continue;
    }

    const validOptions = sel.optionIds
      .map((id) => optionById.get(id.toString()))
      .filter((opt): opt is NonNullable<typeof opt> => Boolean(opt && opt.stepKey === step.key));

    const priceDelta = validOptions.reduce((sum, opt) => sum + opt.additionalPrice, 0);
    totalPrice += priceDelta;

    normalizedSelections.push({
      stepKey: step.key,
      stepTitle: step.title,
      optionIds: validOptions.map((o) => o._id),
      optionNames: validOptions.map((o) => o.name),
      skipped: validOptions.length === 0,
      priceDelta,
    });
  }

  return {
    product,
    selections: normalizedSelections,
    totalPrice,
  };
}

/**
 * Computes what the total price would be if a given step selection were replaced.
 */
export function computeProjectedTotal(
  basePrice: number,
  currentSelections: IDraftSelection[],
  targetStepKey: string,
  newStepPriceDelta: number
): number {
  const otherStepsSum = currentSelections
    .filter((s) => s.stepKey !== targetStepKey)
    .reduce((sum, s) => sum + (s.priceDelta || 0), 0);
  return basePrice + otherStepsSum + newStepPriceDelta;
}
