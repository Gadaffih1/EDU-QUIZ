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

export function Card({
  children,
  className = '',
  padding = 'p-5 sm:p-6',
}: {
  children: ReactNode;
  className?: string;
  padding?: string;
}) {
  return (
    <div
      className={`rounded-2xl bg-white dark:bg-[#161224] border border-[#E9E4F2] dark:border-[#2A2340] ${padding} ${className}`}
    >
      {children}
    </div>
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-gradient-to-r from-[#6D28D9] via-[#7E22CE] to-[#DB2777] text-white hover:brightness-110 active:scale-[0.98] shadow-sm shadow-[#6D28D9]/20',
    secondary:
      'bg-[#F3EFFB] dark:bg-[#241D3A] text-[#4C1D95] dark:text-[#DDD6FE] hover:bg-[#E9E0FA] dark:hover:bg-[#30274D]',
    outline:
      'bg-white dark:bg-[#161224] text-[#171226] dark:text-[#F5F3FA] border border-[#DED7EC] dark:border-[#342B4F] hover:border-[#6D28D9] dark:hover:border-[#A855F7]',
    ghost:
      'bg-transparent text-[#52496B] dark:text-[#BDB4D6] hover:bg-[#F3EFFB] dark:hover:bg-[#241D3A] hover:text-[#171226] dark:hover:text-white',
    danger:
      'bg-[#DC2626] text-white hover:bg-[#B91C1C] active:scale-[0.98]',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'min-h-[38px] px-3.5 py-2 text-xs',
    md: 'min-h-[44px] px-5 py-2.5 text-sm',
    lg: 'min-h-[48px] px-6 py-3 text-base',
  };

  return (
    <button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...rest}>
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
      className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F3EFFB] dark:bg-[#1E1832] border border-[#E9E4F2] dark:border-[#2A2340] ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`min-h-[36px] px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'bg-white dark:bg-[#2C2447] text-[#171226] dark:text-white shadow-xs'
                : 'text-[#5C5375] dark:text-[#ADA3C9] hover:text-[#171226] dark:hover:text-white'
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
  const accentText =
    accent === 'pink'
      ? 'text-[#DB2777] dark:text-[#F472B6]'
      : accent === 'emerald'
        ? 'text-[#059669] dark:text-[#34D399]'
        : accent === 'amber'
          ? 'text-[#D97706] dark:text-[#FBBF24]'
          : 'text-[#6D28D9] dark:text-[#C084FC]';

  return (
    <Card padding="p-5">
      <p className="text-xs font-medium text-[#5C5375] dark:text-[#A99FC4]">{label}</p>
      <p className={`mt-2 text-2xl sm:text-3xl font-bold font-display tabular-nums tracking-tight ${accentText}`}>
        {value}
      </p>
      {subtext && (
        <p className="mt-1.5 text-xs text-[#6B6285] dark:text-[#988EB5]">{subtext}</p>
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
