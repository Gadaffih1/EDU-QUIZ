import React, { Component, type ReactNode, useState } from 'react';
import { AlertTriangle, CheckCircle2, Image as ImageIcon, Info, X } from 'lucide-react';

export function EduQuizzMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="eqBrandGrad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6D28D9" />
          <stop offset="55%" stopColor="#9333EA" />
          <stop offset="100%" stopColor="#DB2777" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#eqBrandGrad)" />
      <path
        d="M11 12.5H23.5M11 18H20.5M11 23.5H18.5"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M23.5 20.5L26 23L28.5 18"
        stroke="#FBCFE8"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export type SurfaceTint = 'default' | 'lavender' | 'sky' | 'mint' | 'peach' | 'rose' | 'butter';

const CARD_TINT_STYLES: Record<SurfaceTint, string> = {
  default:
    'bg-[#FCFAFF] dark:bg-[#19142B] text-[#171226] dark:text-[#F5F3FA] border border-[#DDD4F2] dark:border-[#342B54] border-b-[4px] border-b-[#C4B5E9] dark:border-b-[#0A0714] shadow-[0_10px_24px_-12px_rgba(76,29,149,0.22),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_12px_24px_-12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.06)]',
  lavender:
    'bg-[#F3EEFF] dark:bg-[#22193D] text-[#2E1065] dark:text-[#F5F3FF] border border-[#CFC0FA] dark:border-[#493482] border-b-[4px] border-b-[#A78BFA] dark:border-b-[#130C26] shadow-[0_10px_24px_-12px_rgba(109,40,217,0.26),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_12px_24px_-12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.07)]',
  sky:
    'bg-[#EAF6FF] dark:bg-[#122840] text-[#0C3559] dark:text-[#EFF6FF] border border-[#B3DCFC] dark:border-[#275685] border-b-[4px] border-b-[#60A5FA] dark:border-b-[#081626] shadow-[0_10px_24px_-12px_rgba(14,165,233,0.24),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_12px_24px_-12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.07)]',
  mint:
    'bg-[#E8FBF3] dark:bg-[#0F2D25] text-[#064E3B] dark:text-[#ECFDF5] border border-[#9FE8CA] dark:border-[#1E6352] border-b-[4px] border-b-[#34D399] dark:border-b-[#071A15] shadow-[0_10px_24px_-12px_rgba(16,185,129,0.24),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_12px_24px_-12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.07)]',
  peach:
    'bg-[#FFF3E6] dark:bg-[#332013] text-[#662D08] dark:text-[#FFF7ED] border border-[#FBD2A5] dark:border-[#784821] border-b-[4px] border-b-[#F59E0B] dark:border-b-[#1C1008] shadow-[0_10px_24px_-12px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_12px_24px_-12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.07)]',
  rose:
    'bg-[#FFEBF3] dark:bg-[#361528] text-[#70113B] dark:text-[#FDF2F8] border border-[#FAB8D3] dark:border-[#7A2957] border-b-[4px] border-b-[#F472B6] dark:border-b-[#1E0A16] shadow-[0_10px_24px_-12px_rgba(236,72,153,0.24),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_12px_24px_-12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.07)]',
  butter:
    'bg-[#FEFCE8] dark:bg-[#2E2710] text-[#593E04] dark:text-[#FEFCE8] border border-[#F4E18C] dark:border-[#6E5C1B] border-b-[4px] border-b-[#EAB308] dark:border-b-[#1A1506] shadow-[0_10px_24px_-12px_rgba(234,179,8,0.24),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_12px_24px_-12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.07)]',
};

export function Card({
  children,
  className = '',
  padding = 'p-5 sm:p-6',
  tint = 'default',
  interactive = false,
}: {
  children: ReactNode;
  className?: string;
  padding?: string;
  tint?: SurfaceTint;
  interactive?: boolean;
}) {
  return (
    <div
      className={`rounded-3xl transition-transform duration-150 ${CARD_TINT_STYLES[tint]} ${
        interactive ? 'hover:-translate-y-1 active:translate-y-0.5' : ''
      } ${padding} ${className}`}
    >
      {children}
    </div>
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  tint?: Exclude<SurfaceTint, 'default'>;
}

const BUTTON_TINT_STYLES: Record<Exclude<SurfaceTint, 'default'>, string> = {
  lavender:
    'bg-[#EAE0FF] hover:bg-[#DFD0FF] text-[#3B0764] dark:bg-[#3B2173] dark:hover:bg-[#49298F] dark:text-[#F5F3FF] border border-[#C4B5FD] dark:border-[#6D28D9] border-b-[4px] border-b-[#8B5CF6] dark:border-b-[#1E0F40] shadow-[0_6px_14px_-6px_rgba(109,40,217,0.38),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_6px_14px_-6px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]',
  mint:
    'bg-[#DCFCE7] hover:bg-[#C8F9D9] text-[#064E3B] dark:bg-[#113D31] dark:hover:bg-[#175242] dark:text-[#ECFDF5] border border-[#86EFAC] dark:border-[#1E6B56] border-b-[4px] border-b-[#10B981] dark:border-b-[#07211A] shadow-[0_6px_14px_-6px_rgba(16,185,129,0.35),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_6px_14px_-6px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]',
  sky:
    'bg-[#E0F2FE] hover:bg-[#CBE9FD] text-[#0C4A6E] dark:bg-[#12334F] dark:hover:bg-[#184366] dark:text-[#F0F9FF] border border-[#7DD3FC] dark:border-[#245C8A] border-b-[4px] border-b-[#0EA5E9] dark:border-b-[#071A2B] shadow-[0_6px_14px_-6px_rgba(14,165,233,0.35),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_6px_14px_-6px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]',
  peach:
    'bg-[#FFF1E0] hover:bg-[#FFE3C2] text-[#7C2D12] dark:bg-[#3D2414] dark:hover:bg-[#4F2F1A] dark:text-[#FFF7ED] border border-[#FDBA74] dark:border-[#7D4722] border-b-[4px] border-b-[#F59E0B] dark:border-b-[#211208] shadow-[0_6px_14px_-6px_rgba(245,158,11,0.34),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_6px_14px_-6px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]',
  rose:
    'bg-[#FFE4EE] hover:bg-[#FFD0E2] text-[#831843] dark:bg-[#47162A] dark:hover:bg-[#5C1D37] dark:text-[#FFF1F2] border border-[#F9A8D4] dark:border-[#8C2D55] border-b-[4px] border-b-[#EC4899] dark:border-b-[#260916] shadow-[0_6px_14px_-6px_rgba(236,72,153,0.36),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_6px_14px_-6px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]',
  butter:
    'bg-[#FEF9C3] hover:bg-[#FEF08A] text-[#5C4104] dark:bg-[#3A3010] dark:hover:bg-[#4C3F15] dark:text-[#FEFCE8] border border-[#FDE047] dark:border-[#7A641D] border-b-[4px] border-b-[#EAB308] dark:border-b-[#1F1A06] shadow-[0_6px_14px_-6px_rgba(234,179,8,0.34),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_6px_14px_-6px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  tint,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-2xl transition-all duration-150 whitespace-nowrap shrink-0 hover:-translate-y-0.5 active:translate-y-[2px] active:border-b-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 cursor-pointer';

  const variantToTint: Record<NonNullable<ButtonProps['variant']>, Exclude<SurfaceTint, 'default'>> = {
    primary: 'lavender',
    secondary: 'mint',
    outline: 'sky',
    ghost: 'peach',
    danger: 'rose',
  };

  const resolvedTint = tint ?? variantToTint[variant];

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'min-h-[38px] px-4 py-2 text-xs',
    md: 'min-h-[44px] px-5 py-2.5 text-sm',
    lg: 'min-h-[48px] px-6 py-3 text-base',
  };

  return (
    <button className={`${base} ${BUTTON_TINT_STYLES[resolvedTint]} ${sizes[size]} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = '',
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#F3EFFB] dark:bg-[#1C1630] border border-[#DDD4F2] dark:border-[#342B54] border-b-[3px] border-b-[#C9BCEB] dark:border-b-[#0B0816] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] ${className}`}
    >
      {options.map((opt, idx) => {
        const active = opt.value === value;
        const activeTints = [
          'bg-[#EAE0FF] text-[#3B0764] border-[#B69DF8] border-b-[#7C3AED] dark:bg-[#3B2173] dark:text-[#F5F3FF] dark:border-[#6D28D9]',
          'bg-[#DCFCE7] text-[#064E3B] border-[#86EFAC] border-b-[#10B981] dark:bg-[#113D31] dark:text-[#ECFDF5] dark:border-[#1E6B56]',
          'bg-[#E0F2FE] text-[#0C4A6E] border-[#7DD3FC] border-b-[#0EA5E9] dark:bg-[#12334F] dark:text-[#F0F9FF] dark:border-[#245C8A]',
          'bg-[#FFF1E0] text-[#7C2D12] border-[#FDBA74] border-b-[#F59E0B] dark:bg-[#3D2414] dark:text-[#FFF7ED] dark:border-[#7D4722]',
          'bg-[#FFE4EE] text-[#831843] border-[#F9A8D4] border-b-[#EC4899] dark:bg-[#47162A] dark:text-[#FFF1F2] dark:border-[#8C2D55]',
        ];
        const activeStyle = activeTints[idx % activeTints.length];
        return (
          <button
            key={opt.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`min-h-[38px] px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? `${activeStyle} border border-b-[3px] shadow-xs -translate-y-[1px]`
                : 'text-[#4C4266] dark:text-[#BDB4D6] hover:bg-white/70 dark:hover:bg-[#2A2146] hover:text-[#171226] dark:hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function StatMetric({
  label,
  value,
  subtext,
  accent,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  accent?: 'violet' | 'pink' | 'emerald' | 'amber';
}) {
  const tint: SurfaceTint =
    accent === 'pink'
      ? 'rose'
      : accent === 'emerald'
        ? 'mint'
        : accent === 'amber'
          ? 'peach'
          : 'lavender';

  const labelTone =
    accent === 'pink'
      ? 'text-[#831843] dark:text-[#FBCFE8]'
      : accent === 'emerald'
        ? 'text-[#065F46] dark:text-[#A7F3D0]'
        : accent === 'amber'
          ? 'text-[#7C2D12] dark:text-[#FDE68A]'
          : 'text-[#4C1D95] dark:text-[#DDD6FE]';

  const valueTone =
    accent === 'pink'
      ? 'text-[#70113B] dark:text-[#F9A8D4]'
      : accent === 'emerald'
        ? 'text-[#064E3B] dark:text-[#6EE7B7]'
        : accent === 'amber'
          ? 'text-[#662D08] dark:text-[#FCD34D]'
          : 'text-[#2E1065] dark:text-[#E9D5FF]';

  const subTone =
    accent === 'pink'
      ? 'text-[#831843]/85 dark:text-[#FBCFE8]/80'
      : accent === 'emerald'
        ? 'text-[#065F46]/85 dark:text-[#A7F3D0]/80'
        : accent === 'amber'
          ? 'text-[#7C2D12]/85 dark:text-[#FDE68A]/80'
          : 'text-[#4C1D95]/85 dark:text-[#DDD6FE]/80';

  return (
    <Card padding="p-5" tint={tint} interactive>
      <p className={`text-xs font-semibold ${labelTone}`}>{label}</p>
      <p className={`mt-2 text-2xl sm:text-3xl font-bold font-display tabular-nums tracking-tight ${valueTone}`}>
        {value}
      </p>
      {subtext && (
        <p className={`mt-1.5 text-xs ${subTone}`}>{subtext}</p>
      )}
    </Card>
  );
}

export function ProgressBar({
  value,
  max = 100,
  label,
  valueText,
}: {
  value: number;
  max?: number;
  label?: string;
  valueText?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  return (
    <div className="w-full">
      {(label || valueText) && (
        <div className="flex items-center justify-between gap-2 mb-1.5 text-xs">
          <span className="font-medium text-[#463D5E] dark:text-[#CFC7E6] truncate">{label}</span>
          <span className="font-mono tabular-nums text-[#6B6285] dark:text-[#9F95BC] shrink-0">
            {valueText ?? `${pct}%`}
          </span>
        </div>
      )}
      <div className="h-2.5 w-full rounded-full bg-[#EFEAF8] dark:bg-[#241D3A] overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] to-[#DB2777] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#2E1065] via-[#581C87] to-[#831843] text-white/90 p-6 ${className}`}
      >
        <ImageIcon className="w-8 h-8 opacity-80" aria-hidden="true" />
        <span className="text-sm font-medium text-center max-w-xs">{fallbackTitle || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0D0B14]/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#161224] border border-[#E9E4F2] dark:border-[#2A2340] p-6 shadow-2xl`}
      >
        <div className="flex items-center justify-between gap-4 pb-4 mb-5 border-b border-[#EFEAF8] dark:border-[#2A2340]">
          <h3 className="text-lg font-bold font-display text-[#171226] dark:text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[#5C5375] dark:text-[#A99FC4] hover:bg-[#F3EFFB] dark:hover:bg-[#241D3A] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function NoticeBanner({
  tone = 'info',
  message,
  onDismiss,
}: {
  tone?: 'info' | 'success' | 'error';
  message: string;
  onDismiss?: () => void;
}) {
  const styles =
    tone === 'success'
      ? 'bg-[#ECFDF5] dark:bg-[#052E16]/60 border-[#A7F3D0] dark:border-[#065F46] text-[#065F46] dark:text-[#A7F3D0]'
      : tone === 'error'
        ? 'bg-[#FEF2F2] dark:bg-[#450A0A]/60 border-[#FECACA] dark:border-[#991B1B] text-[#991B1B] dark:text-[#FECACA]'
        : 'bg-[#F5F3FF] dark:bg-[#2E1065]/50 border-[#DDD6FE] dark:border-[#5B21B6] text-[#4C1D95] dark:text-[#DDD6FE]';

  const Icon = tone === 'success' ? CheckCircle2 : tone === 'error' ? AlertTriangle : Info;

  return (
    <div className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${styles}`}>
      <div className="flex items-start gap-2.5">
        <Icon className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="p-1 opacity-75 hover:opacity-100 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#D8CFE8] dark:border-[#342B4F] p-8 sm:p-10 text-center">
      <h4 className="text-base font-semibold font-display text-[#171226] dark:text-white">{title}</h4>
      <p className="mt-2 text-sm text-[#5C5375] dark:text-[#A99FC4] max-w-md mx-auto">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAF9FC] dark:bg-[#0D0B14]">
          <Card className="max-w-lg w-full text-center">
            <AlertTriangle className="w-10 h-10 text-[#DC2626] mx-auto mb-3" />
            <h2 className="text-xl font-bold font-display text-[#171226] dark:text-white">
              Something interrupted this view
            </h2>
            <p className="mt-2 text-sm text-[#5C5375] dark:text-[#A99FC4] break-words">
              {this.state.errorMessage.slice(0, 260)}
            </p>
            <div className="mt-6 flex justify-center">
              <Button onClick={() => this.setState({ hasError: false, errorMessage: '' })}>
                Reload View
              </Button>
            </div>
          </Card>
        </div>
      );
    }
    return this.props.children;
  }
}
