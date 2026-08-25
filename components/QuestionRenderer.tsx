'use client';

import { Question, AnswerValue, QuestionOption } from '@/lib/types';
import { isQuestionVisible, isOptionAvailable } from '@/lib/conditions';

interface QuestionRendererProps {
  question: Question;
  value: AnswerValue;
  onChange: (value: AnswerValue) => void;
  allSelections: Record<string, AnswerValue>;
}

export function QuestionRenderer({
  question,
  value,
  onChange,
  allSelections,
}: QuestionRendererProps) {
  const visible = isQuestionVisible(question, allSelections);
  if (!visible) return null;

  const currentValue = value ?? question.defaultValue ?? (question.type === 'multi' ? [] : '');

  const handleMultiToggle = (optValue: string) => {
    const arr = Array.isArray(currentValue) ? [...currentValue] : [];
    if (arr.includes(optValue)) {
      onChange(arr.filter((v) => v !== optValue));
    } else {
      onChange([...arr, optValue]);
    }
  };

  return (
    <div className="question-group">
      <div className="mb-3 flex items-start justify-between gap-4">
        <div>
          <label className="text-[15px] font-medium">
            {question.label}
            {question.required && <span className="ml-1 text-[#5C6B57]">*</span>}
          </label>
          {question.helpText && (
            <p className="mt-1 text-xs leading-snug text-[#8B6F4E]">{question.helpText}</p>
          )}
        </div>
      </div>

      {/* SELECT / DROPDOWN */}
      {(question.type === 'select' || question.type === 'radio') && question.options && (
        <div className={question.type === 'radio' ? 'space-y-2' : ''}>
          <select
            className="w-full rounded-xl px-4 py-3 text-[15px]"
            value={String(currentValue || '')}
            onChange={(e) => onChange(e.target.value)}
          >
            <option value="">— Select —</option>
            {question.options.map((opt) => {
              const available = isOptionAvailable(opt, allSelections);
              return (
                <option key={opt.value} value={opt.value} disabled={!available}>
                  {opt.label}
                  {opt.priceDelta ? `  (+$${opt.priceDelta})` : ''}
                  {!available ? '  (not available with current selections)' : ''}
                </option>
              );
            })}
          </select>

          {/* Also render nice radio buttons for radio type */}
          {question.type === 'radio' && (
            <div className="mt-3 space-y-2 pl-1">
              {question.options.map((opt) => {
                const available = isOptionAvailable(opt, allSelections);
                const isSelected = String(currentValue) === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex items-start gap-3 rounded-lg border p-3 transition ${
                      !available ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-white'
                    } ${isSelected ? 'border-[#5C6B57] bg-white' : 'border-[#D4C5B0]'}`}
                  >
                    <input
                      type="radio"
                      name={question.id}
                      value={opt.value}
                      checked={isSelected}
                      disabled={!available}
                      onChange={() => onChange(opt.value)}
                      className="mt-1"
                    />
                    <div className="flex-1 text-sm leading-snug">
                      <div>{opt.label}</div>
                      {opt.priceDelta !== undefined && (
                        <div className="text-xs text-[#5C6B57] font-medium">
                          {opt.priceDelta > 0 ? '+' : ''}${opt.priceDelta}
                        </div>
                      )}
                      {opt.description && (
                        <div className="mt-0.5 text-xs text-[#8B6F4E]">{opt.description}</div>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MULTI-SELECT (checkboxes) */}
      {question.type === 'multi' && question.options && (
        <div className="space-y-2">
          {question.options.map((opt) => {
            const available = isOptionAvailable(opt, allSelections);
            const checked = Array.isArray(currentValue) && currentValue.includes(opt.value);
            return (
              <label
                key={opt.value}
                className={`flex items-start gap-3 rounded-lg border p-3 transition ${
                  !available ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-white'
                } ${checked ? 'border-[#5C6B57] bg-white' : 'border-[#D4C5B0]'}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!available}
                  onChange={() => handleMultiToggle(opt.value)}
                  className="mt-1"
                />
                <div className="flex-1 text-sm leading-snug">
                  <div>{opt.label}</div>
                  {opt.priceDelta !== undefined && opt.priceDelta !== 0 && (
                    <div className="text-xs text-[#5C6B57] font-medium">
                      +${opt.priceDelta} each
                    </div>
                  )}
                  {opt.description && (
                    <div className="mt-0.5 text-xs text-[#8B6F4E]">{opt.description}</div>
                  )}
                </div>
              </label>
            );
          })}
        </div>
      )}

      {/* SINGLE CHECKBOX */}
      {question.type === 'checkbox' && (
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#D4C5B0] p-3 hover:bg-white">
          <input
            type="checkbox"
            checked={Boolean(currentValue)}
            onChange={(e) => onChange(e.target.checked)}
            className="mt-1"
          />
          <div className="text-sm">
            Yes{question.priceDelta ? ` (+$${question.priceDelta})` : ''}
            {question.helpText && (
              <span className="block text-xs text-[#8B6F4E] mt-0.5">{question.helpText}</span>
            )}
          </div>
        </label>
      )}

      {/* TEXT */}
      {question.type === 'text' && (
        <input
          type="text"
          className="w-full rounded-xl px-4 py-3 text-[15px]"
          placeholder={question.placeholder}
          value={String(currentValue || '')}
          onChange={(e) => onChange(e.target.value)}
        />
      )}

      {/* TEXTAREA */}
      {question.type === 'textarea' && (
        <textarea
          className="w-full rounded-xl px-4 py-3 text-[15px] min-h-[92px] resize-y"
          placeholder={question.placeholder}
          value={String(currentValue || '')}
          onChange={(e) => onChange(e.target.value)}
        />
      )}

      {/* NUMBER */}
      {question.type === 'number' && (
        <div className="flex items-center gap-3">
          <input
            type="number"
            min={question.id === 'quantity' || question.id.includes('Count') ? 1 : 0}
            className="w-28 rounded-xl px-4 py-3 text-[15px] font-medium"
            value={Number(currentValue) || ''}
            onChange={(e) => onChange(Number(e.target.value) || 0)}
          />
          {question.unitLabel && (
            <span className="text-sm text-[#6B5646]">{question.unitLabel}</span>
          )}
        </div>
      )}

      {/* DATE */}
      {question.type === 'date' && (
        <input
          type="date"
          className="w-full rounded-xl px-4 py-3 text-[15px]"
          value={String(currentValue || '')}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
