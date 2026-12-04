import React from 'react';
import { ArrowDown, ArrowUp, Check } from 'lucide-react';
import type { StudentQuestion } from '../types/eduquizz.ts';
import { SafeImage } from './ui/DesignSystem.tsx';

const CHOICE_ACCENTS = [
  'bg-[#F3EEFF] hover:bg-[#EAE0FF] text-[#2E1065] dark:bg-[#22193D] dark:text-[#F5F3FF] border-[#C4B5FD] dark:border-[#5B3EA8] border-b-[#8B5CF6]',
  'bg-[#FFEBF3] hover:bg-[#FFDCEB] text-[#70113B] dark:bg-[#361528] dark:text-[#FDF2F8] border-[#F9A8D4] dark:border-[#8C2D55] border-b-[#EC4899]',
  'bg-[#EAF6FF] hover:bg-[#D8EEFF] text-[#0C3559] dark:bg-[#122840] dark:text-[#EFF6FF] border-[#93C5FD] dark:border-[#275685] border-b-[#0EA5E9]',
  'bg-[#E8FBF3] hover:bg-[#D5F7E8] text-[#064E3B] dark:bg-[#0F2D25] dark:text-[#ECFDF5] border-[#86EFAC] dark:border-[#1E6352] border-b-[#10B981]',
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
          <div className="aspect-[16/9] max-h-[280px] w-full rounded-2xl overflow-hidden border border-[#E9E4F2] dark:border-[#2A2340]">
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                className={`min-h-[58px] p-4 rounded-2xl border border-b-[4px] text-left transition-all duration-150 flex items-center gap-3 hover:-translate-y-0.5 active:translate-y-[2px] active:border-b-[2px] shadow-[0_8px_16px_-10px_rgba(30,20,60,0.28),inset_0_1px_0_rgba(255,255,255,0.8)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  selected
                    ? 'border-[#6D28D9] dark:border-[#C084FC] border-b-[#4C1D95] bg-[#FEF08A] dark:bg-[#4C1D95] text-[#3B0764] dark:text-white ring-2 ring-[#6D28D9]/40'
                    : CHOICE_ACCENTS[idx % CHOICE_ACCENTS.length]
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-xl font-mono text-sm font-bold flex items-center justify-center shrink-0 ${
                    selected
                      ? 'bg-[#6D28D9] text-white'
                      : 'bg-white/85 dark:bg-black/30 text-current'
                  }`}
                >
                  {String.fromCharCode(65 + idx)}
                </span>
                <span className="text-sm sm:text-base font-semibold leading-snug">{opt}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Multiple Select */}
      {question.type === 'multiple_select' && (
        <div className="space-y-2.5">
          <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">Select all answers that apply.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                  className={`min-h-[56px] p-4 rounded-2xl border border-b-[4px] text-left transition-all duration-150 flex items-center justify-between gap-3 hover:-translate-y-0.5 active:translate-y-[2px] active:border-b-[2px] shadow-[0_8px_16px_-10px_rgba(30,20,60,0.28),inset_0_1px_0_rgba(255,255,255,0.8)] cursor-pointer disabled:opacity-60 ${
                    selected
                      ? 'border-[#6D28D9] dark:border-[#C084FC] border-b-[#4C1D95] bg-[#FEF08A] dark:bg-[#4C1D95] text-[#3B0764] dark:text-white ring-2 ring-[#6D28D9]/40'
                      : CHOICE_ACCENTS[idx % CHOICE_ACCENTS.length]
                  }`}
                >
                  <span className="text-sm font-semibold">{opt}</span>
                  <span
                    className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${
                      selected
                        ? 'bg-[#6D28D9] text-white border-[#6D28D9]'
                        : 'bg-white/80 dark:bg-black/25 border-current/30'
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
