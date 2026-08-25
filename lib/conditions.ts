/**
 * Dependency evaluation engine.
 * This is the heart of "questions that only appear based on previous answers".
 * Keep the logic simple and readable so the bakery owner can understand/modify conditions.
 */

import { Condition, AnswerValue, QuestionOption } from './types';

export function evaluateCondition(
  condition: Condition,
  selections: Record<string, AnswerValue>
): boolean {
  const rawAnswer = selections[condition.questionId];
  const answer = normalizeAnswer(rawAnswer);
  const target = condition.value;

  switch (condition.operator) {
    case 'equals':
      return answer === target;

    case 'notEquals':
      return answer !== target;

    case 'includes':
      if (Array.isArray(answer)) {
        return answer.includes(String(target));
      }
      return String(answer).includes(String(target));

    case 'notIncludes':
      if (Array.isArray(answer)) {
        return !answer.includes(String(target));
      }
      return !String(answer).includes(String(target));

    case 'greaterThan':
      return Number(answer) > Number(target);

    case 'lessThan':
      return Number(answer) < Number(target);

    default:
      return true;
  }
}

function normalizeAnswer(value: AnswerValue): string | number | boolean | string[] {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  return String(value).trim();
}

/**
 * Should this entire question be shown to the customer right now?
 */
export function isQuestionVisible(
  question: { visibleIf?: Condition[] },
  selections: Record<string, AnswerValue>
): boolean {
  if (!question.visibleIf || question.visibleIf.length === 0) {
    return true;
  }
  return question.visibleIf.every((cond) => evaluateCondition(cond, selections));
}

/**
 * Should this specific option be selectable? (used for disabling incompatible choices)
 */
export function isOptionAvailable(
  option: QuestionOption,
  selections: Record<string, AnswerValue>
): boolean {
  if (!option.disabledIf || option.disabledIf.length === 0) {
    return true;
  }
  // Option is available only if NONE of the "disabledIf" conditions are true
  return !option.disabledIf.some((cond) => evaluateCondition(cond, selections));
}

/**
 * Helper for common patterns in your menu config.
 * Example usage in visibleIf:
 *   visibleIf: [ whenSizeIs('2-tier') ]
 */
export const when = {
  equals: (questionId: string, value: string | number | boolean): Condition => ({
    questionId,
    operator: 'equals',
    value,
  }),
  notEquals: (questionId: string, value: string | number | boolean): Condition => ({
    questionId,
    operator: 'notEquals',
    value,
  }),
  includes: (questionId: string, value: string): Condition => ({
    questionId,
    operator: 'includes',
    value,
  }),
  greaterThan: (questionId: string, value: number): Condition => ({
    questionId,
    operator: 'greaterThan',
    value,
  }),
};
