/**
 * Dynamic pricing engine for dependent customizations.
 *
 * Rules (keep these simple and documented):
 * - Always start with the item's basePrice
 * - Every selected option's priceDelta is added (supports negative for discounts if you want)
 * - Multi-select questions add priceDelta for EVERY selected option
 * - Number questions with pricePerUnit: (enteredValue - 1) * pricePerUnit   (the "1" is covered by base)
 * - A question can also have a top-level priceDelta (useful for "yes" checkboxes or personalization fees)
 * - Text/textarea answers can trigger a flat fee via question.priceDelta if you set one
 */

import { MenuItem, Question, AnswerValue, PriceBreakdownLine } from './types';

export interface CalculatedPrice {
  unitPrice: number;
  totalPrice: number;
  breakdown: PriceBreakdownLine[];
}

/**
 * Calculate the price for ONE configured item (before multiplying by quantity).
 */
export function calculateConfiguredPrice(
  item: MenuItem,
  selections: Record<string, AnswerValue>
): CalculatedPrice {
  let unitPrice = item.basePrice;
  const breakdown: PriceBreakdownLine[] = [
    { label: item.name, amount: item.basePrice },
  ];

  for (const question of item.questions) {
    const answer = selections[question.id];
    if (answer === null || answer === undefined || answer === '' || answer === false) {
      continue;
    }

    // 1. Question-level flat priceDelta (checkbox "yes", personalization fee, etc.)
    if (question.priceDelta && question.priceDelta !== 0) {
      // Only apply if the question has a meaningful answer
      const hasMeaningfulAnswer =
        typeof answer === 'boolean' ? answer === true :
        Array.isArray(answer) ? answer.length > 0 :
        String(answer).trim().length > 0;

      if (hasMeaningfulAnswer) {
        unitPrice += question.priceDelta;
        breakdown.push({
          label: question.label,
          amount: question.priceDelta,
        });
      }
    }

    // 2. Choice-based questions (select, radio, multi)
    if (question.options && question.options.length > 0) {
      const selectedValues = Array.isArray(answer) ? answer : [String(answer)];

      for (const selected of selectedValues) {
        const opt = question.options.find((o) => o.value === selected);
        if (opt?.priceDelta) {
          unitPrice += opt.priceDelta;
          breakdown.push({
            label: `${question.label}: ${opt.label}`,
            amount: opt.priceDelta,
          });
        }
      }
    }

    // 3. Number inputs with per-unit pricing (e.g. extra tiers, extra dozen)
    if (question.type === 'number' && question.pricePerUnit && typeof answer === 'number' && answer > 0) {
      // Convention: first unit is included in base price. Additional units cost pricePerUnit each.
      const additionalUnits = Math.max(0, answer - 1);
      if (additionalUnits > 0) {
        const extraCost = additionalUnits * question.pricePerUnit;
        unitPrice += extraCost;
        breakdown.push({
          label: `${question.label} (+${additionalUnits} ${question.unitLabel || 'unit(s)'})`,
          amount: extraCost,
        });
      }
    }
  }

  // Round to 2 decimals for money
  const roundedUnit = Math.round(unitPrice * 100) / 100;

  return {
    unitPrice: roundedUnit,
    totalPrice: roundedUnit, // caller multiplies by quantity
    breakdown,
  };
}

/**
 * Convenience wrapper that also multiplies by quantity.
 */
export function calculateLineTotal(
  item: MenuItem,
  selections: Record<string, AnswerValue>,
  quantity: number
): CalculatedPrice {
  const perUnit = calculateConfiguredPrice(item, selections);
  const total = Math.round(perUnit.unitPrice * quantity * 100) / 100;

  return {
    unitPrice: perUnit.unitPrice,
    totalPrice: total,
    breakdown: perUnit.breakdown,
  };
}

/**
 * Format a full price breakdown as readable text (for Square notes, emails, receipts).
 */
export function formatBreakdownForSquare(
  itemName: string,
  quantity: number,
  unitPrice: number,
  breakdown: PriceBreakdownLine[],
  specialInstructions?: string
): string {
  const lines: string[] = [];

  lines.push(`${quantity} × ${itemName} @ $${unitPrice.toFixed(2)} each = $${(unitPrice * quantity).toFixed(2)}`);
  lines.push('');

  if (breakdown.length > 1) {
    lines.push('Customization breakdown:');
    for (const line of breakdown.slice(1)) {
      const sign = line.amount >= 0 ? '+' : '';
      lines.push(`  ${sign}$${line.amount.toFixed(2)}  — ${line.label}`);
    }
    lines.push('');
  }

  if (specialInstructions && specialInstructions.trim()) {
    lines.push('Customer notes:');
    lines.push(specialInstructions.trim());
  }

  return lines.join('\n');
}
