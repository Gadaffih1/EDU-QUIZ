import React from 'react';
import { ArrowDown, ArrowUp, Check } from 'lucide-react';
import type { StudentQuestion } from '../types/eduquizz.ts';
import { SafeImage } from './ui/DesignSystem.tsx';

const CHOICE_ACCENTS = [
  'border-[#7C3AED]/40 bg-[#F5F3FF] dark:bg-[#231942] hover:border-[#6D28D9]',
  'border-[#DB2777]/40 bg-[#FDF2F8] dark:bg-[#3B152C] hover:border-[#DB2777]',
  'border-[#0284C7]/40 bg-[#F0F9FF] dark:bg-[#112A3E] hover:border-[#0284C7]',
  'border-[#D97706]/40 bg-[#FFFBEB] dark:bg-[#36260E] hover:border-[#D97706]',
];

export function QuestionAnswerInput({
  question,
  value,
  onChange,
  disabled = false,
  onInstantSubmit,
}: {
  question: StudentQuestion;
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  onInstantSubmit?: (answers: string[]) => void;
}) {
  const isSingleChoice =
    question.type === 'multiple_choice' ||
    question.type === 'true_false' ||
    question.type === 'image_based' ||
    question.type === 'diagram_based';

  return (
    <div className="space-y-4">
      {/* Visual / Diagram Display */}
      {(question.type === 'image_based' || question.type === 'diagram_based') && question.mediaUrl && (
        <div className="space-y-2">
          <div className="aspect-[16/9] max-h-[280px] w-full rounded-xl overflow-hidden border border-[#E9E4F2] dark:border-[#2A2340]">
            <SafeImage
              src={question.mediaUrl}
              alt="Question reference visual"
              className="w-full h-full object-cover"
            />
          </div>
          {question.diagramLabels && question.diagramLabels.length > 0 && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#52496B] dark:text-[#B4ABC9]">
              {question.diagramLabels.map((lbl, idx) => (
                <span key={idx} className="font-medium">
                  {lbl}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Single Choice / True-False / Image / Diagram */}
      {isSingleChoice && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {question.options.map((opt, idx) => {
            const selected = value[0] === opt;
            return (
              <button
                key={idx}
                type="button"
                disabled={disabled}
                onClick={() => {
                  const next = [opt];
                  onChange(next);
                  if (onInstantSubmit) onInstantSubmit(next);
                }}
                className={`min-h-[56px] p-4 rounded-xl border-2 text-left transition-all flex items-center gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  selected
                    ? 'border-[#6D28D9] dark:border-[#C084FC] bg-[#6D28D9] text-white shadow-sm'
                    : `${CHOICE_ACCENTS[idx % CHOICE_ACCENTS.length]} text-[#171226] dark:text-white`
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-lg font-mono text-sm font-bold flex items-center justify-center shrink-0 ${
                    selected
                      ? 'bg-white/20 text-white'
                      : 'bg-white/80 dark:bg-black/25 text-[#171226] dark:text-white'
                  }`}
                >
                  {String.fromCharCode(65 + idx)}
                </span>
                <span className="text-sm sm:text-base font-medium leading-snug">{opt}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Multiple Select */}
      {question.type === 'multiple_select' && (
        <div className="space-y-2.5">
          <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">Select all answers that apply.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {question.options.map((opt, idx) => {
              const selected = value.includes(opt);
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    const next = selected ? value.filter((v) => v !== opt) : [...value, opt];
                    onChange(next);
                  }}
                  className={`min-h-[54px] p-4 rounded-xl border-2 text-left transition-all flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60 ${
                    selected
                      ? 'border-[#6D28D9] dark:border-[#C084FC] bg-[#6D28D9] text-white'
                      : 'border-[#DED7EC] dark:border-[#342B4F] bg-[#FAF9FC] dark:bg-[#0D0B14] text-[#171226] dark:text-white hover:border-[#6D28D9]'
                  }`}
                >
                  <span className="text-sm font-medium">{opt}</span>
                  <span
                    className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${
                      selected
                        ? 'bg-white text-[#6D28D9] border-white'
                        : 'border-[#B9AECB] dark:border-[#493E6E]'
                    }`}
                  >
                    {selected && <Check className="w-4 h-4" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Matching Pairs */}
      {question.type === 'matching' && question.matchingLeft && (
        <div className="space-y-3">
          <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
            Choose the correct match on the right for each item on the left.
          </p>
          {question.matchingLeft.map((leftItem, idx) => {
            const currentPair = value[idx] || `${leftItem}=>`;
            const selectedRight = currentPair.split('=>')[1] || '';
            return (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#E9E4F2] dark:border-[#2A2340]"
              >
                <span className="text-sm font-semibold">{leftItem}</span>
                <select
                  disabled={disabled}
                  value={selectedRight}
                  onChange={(e) => {
                    const next = question.matchingLeft!.map((l, k) => {
                      if (k === idx) return `${l}=>${e.target.value}`;
                      return value[k] || `${l}=>`;
                    });
                    onChange(next);
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#161224] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                >
                  <option value="">Select match...</option>
                  {(question.matchingRightShuffled || []).map((rOpt, ri) => (
                    <option key={ri} value={rOpt}>{rOpt}</option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      )}

      {/* Ordering & Sequencing */}
      {question.type === 'ordering' && (
        <div className="space-y-2.5">
          <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
            Arrange these steps from first (1) to last using the up/down buttons.
          </p>
          {(value.length > 0 ? value : question.orderingItemsShuffled || []).map((item, idx, arr) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#E9E4F2] dark:border-[#2A2340]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-[#F3EFFB] dark:bg-[#241D3A] text-[#6D28D9] dark:text-[#C084FC] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span className="text-sm font-medium">{item}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={disabled || idx === 0}
                  aria-label="Move item up"
                  onClick={() => {
                    const copy = [...arr];
                    [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                    onChange(copy);
                  }}
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-[#DED7EC] dark:border-[#342B4F] disabled:opacity-40 cursor-pointer"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={disabled || idx === arr.length - 1}
                  aria-label="Move item down"
                  onClick={() => {
                    const copy = [...arr];
                    [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                    onChange(copy);
                  }}
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-[#DED7EC] dark:border-[#342B4F] disabled:opacity-40 cursor-pointer"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Short Answer */}
      {question.type === 'short_answer' && (
        <div>
          <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1.5">
            Type your answer
          </label>
          <input
            type="text"
            disabled={disabled}
            value={value[0] || ''}
            onChange={(e) => onChange([e.target.value])}
            placeholder="Enter concise answer..."
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-base"
          />
        </div>
      )}
    </div>
  );
}
