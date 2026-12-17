import React, { useEffect } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Brain,
  CheckCircle2,
  Info,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import type { FailureMode, RiskLevel } from '../../../shared/types';

export function DataTraceLogo({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect
        width="32"
        height="32"
        rx="8"
        fill="#0F291F"
        stroke="#C69749"
        strokeOpacity="0.6"
        strokeWidth="1.2"
      />
      <path
        d="M8 10.5H13.5C16.5376 10.5 19 12.9624 19 16C19 19.0376 16.5376 21.5 13.5 21.5H8V10.5Z"
        stroke="#F7F3EA"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M19 16H21.5" stroke="#C69749" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="23.5" cy="16" r="3" fill="#7A1C33" stroke="#F7F3EA" strokeWidth="1" />
    </svg>
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'memory';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7A1C33] disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer select-none';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-[#7A1C33] text-[#FFFDF8] border border-[#5C1224] shadow-[0_2px_6px_rgba(122,28,51,0.28)] hover:bg-[#5E1325] hover:-translate-y-0.5 active:translate-y-0',
    secondary:
      'bg-[#EFE9DA] text-[#11241C] border border-[#CFC3AC] shadow-[0_1px_2px_rgba(15,41,31,0.06)] hover:bg-[#E5DEC9] hover:border-[#B5A588] hover:-translate-y-0.5 active:translate-y-0',
    memory:
      'bg-[#143D2E] text-[#F7F3EA] border border-[#0B2219] shadow-[0_2px_6px_rgba(15,41,31,0.25)] hover:bg-[#0E2B20] hover:-translate-y-0.5 active:translate-y-0',
    ghost:
      'bg-transparent text-[#52665C] border border-transparent hover:text-[#11241C] hover:bg-[#EFE9DA]',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'px-3.5 py-1.5 text-xs min-h-[34px]',
    md: 'px-4 py-2 text-sm min-h-[40px]',
    lg: 'px-5 py-2.5 text-sm min-h-[44px]',
  };

  return (
    <button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Card({
  className = '',
  tone = 'cream',
  interactive = false,
  children,
}: {
  className?: string;
  tone?: 'cream' | 'forest';
  interactive?: boolean;
  children: React.ReactNode;
}) {
  const surface = tone === 'forest' ? 'surface-forest' : 'surface-cream';
  return (
    <div
      className={`${surface} ${interactive ? 'surface-cream-interactive' : ''} rounded-xl ${className}`}
    >
      {children}
    </div>
  );
}

export function Badge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: 'neutral' | 'primary' | 'memory' | 'success' | 'danger';
  children: React.ReactNode;
  className?: string;
}) {
  const tones: Record<NonNullable<typeof tone>, string> = {
    neutral: 'bg-[#EFE9DA] text-[#11241C] border-[#D6CCB6]',
    primary: 'bg-[#F9EBEE] text-[#7A1C33] border-[#E4B8C2]',
    memory: 'bg-[#E5EFE9] text-[#143D2E] border-[#B6D1C2]',
    success: 'bg-[#E4F4EC] text-[#145C3E] border-[#AEDBC4]',
    danger: 'bg-[#FBEAED] text-[#8E1733] border-[#E8B4BF]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-semibold rounded-md border whitespace-nowrap shrink-0 ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function RiskBadge({ risk }: { risk: RiskLevel }) {
  const config: Record<
    RiskLevel,
    { label: string; classes: string; icon: React.ReactNode }
  > = {
    critical: {
      label: 'Critical Risk',
      classes: 'bg-[#FBEAED] text-[#8E1733] border-[#E2A8B5]',
      icon: <AlertOctagon className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    high: {
      label: 'High Risk',
      classes: 'bg-[#FDF0E6] text-[#A64B14] border-[#ECC5AA]',
      icon: <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    medium: {
      label: 'Medium Risk',
      classes: 'bg-[#FBF5DE] text-[#855F0D] border-[#E6D395]',
      icon: <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    low: {
      label: 'Low / Safe',
      classes: 'bg-[#E4F4EC] text-[#145C3E] border-[#AEDBC4]',
      icon: <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />,
    },
  };

  const c = config[risk];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-semibold rounded-md border whitespace-nowrap shrink-0 ${c.classes}`}
    >
      {c.icon}
      {c.label}
    </span>
  );
}

export function FailureModeBadge({ mode }: { mode: FailureMode }) {
  const map: Record<FailureMode, { label: string; classes: string }> = {
    crash: {
      label: 'Service Crash',
      classes: 'bg-[#FBEAED] text-[#8E1733] border-[#E8B4BF]',
    },
    silent_wrong_result: {
      label: 'Silent Wrong Result',
      classes: 'bg-[#FDF0E6] text-[#A64B14] border-[#ECC5AA]',
    },
    silent_drop: {
      label: 'Silent Record Drop',
      classes: 'bg-[#FBF5DE] text-[#855F0D] border-[#E6D395]',
    },
    none: {
      label: 'No Runtime Failure',
      classes: 'bg-[#E4F4EC] text-[#145C3E] border-[#AEDBC4]',
    },
  };

  const item = map[mode];
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${item.classes}`}
    >
      {item.label}
    </span>
  );
}

export interface StepItem {
  key: 'detect' | 'recall' | 'analyze' | 'recommend' | 'learn';
  label: string;
  description: string;
  durationMs?: number;
  status: 'pending' | 'active' | 'completed' | 'skipped';
}

export function Stepper({ steps }: { steps: StepItem[] }) {
  return (
    <ol className="grid grid-cols-1 sm:grid-cols-5 gap-3" aria-label="Agent pipeline steps">
      {steps.map((step, idx) => {
        const isMemory = step.key === 'recall' || step.key === 'learn';
        const ringClass =
          step.status === 'active'
            ? 'border-[#7A1C33] bg-[#F9EBEE] shadow-[0_2px_10px_rgba(122,28,51,0.14)]'
            : step.status === 'completed'
              ? isMemory
                ? 'border-[#143D2E]/45 bg-[#E8F1EC]'
                : 'border-[#CFC3AC] bg-[#FFFDF8]'
              : 'border-[#E2D9C5] bg-[#F3EDE0]';

        return (
          <li
            key={step.key}
            className={`rounded-xl border p-3.5 transition-all duration-150 ${ringClass}`}
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-mono tabular-nums text-[#52665C]">
                0{idx + 1}
                {typeof step.durationMs === 'number' && step.durationMs > 0
                  ? ` · ${step.durationMs}ms`
                  : ''}
              </span>
              {step.status === 'completed' ? (
                isMemory ? (
                  <Brain className="w-4 h-4 text-[#143D2E]" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#145C3E]" aria-hidden="true" />
                )
              ) : step.status === 'active' ? (
                <span className="text-xs font-semibold text-[#7A1C33]">Running</span>
              ) : (
                <span className="text-xs text-[#52665C]">
                  {step.status === 'skipped' ? 'Ready' : 'Queued'}
                </span>
              )}
            </div>
            <p className="text-sm font-semibold text-[#11241C]">{step.label}</p>
            <p className="text-xs text-[#52665C] mt-0.5 leading-relaxed">{step.description}</p>
          </li>
        );
      })}
    </ol>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse bg-[#EAE2D1] border border-[#DDD3BE] rounded-xl ${className}`}
      aria-hidden="true"
    />
  );
}

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info' | 'memory';
  title: string;
  description?: string;
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const icon =
          t.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#145C3E] shrink-0" />
          ) : t.tone === 'memory' ? (
            <Brain className="w-4 h-4 text-[#143D2E] shrink-0" />
          ) : t.tone === 'error' ? (
            <XCircle className="w-4 h-4 text-[#8E1733] shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[#7A1C33] shrink-0" />
          );
        const border =
          t.tone === 'memory'
            ? 'border-[#143D2E]/40'
            : t.tone === 'error'
              ? 'border-[#8E1733]'
              : 'border-[#CFC3AC]';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto surface-cream border ${border} rounded-xl p-3.5 flex items-start gap-3`}
          >
            <div className="mt-0.5">{icon}</div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-[#11241C]">{t.title}</p>
              {t.description && (
                <p className="text-xs text-[#52665C] mt-0.5 leading-relaxed">{t.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-[#52665C] hover:text-[#11241C] p-1 rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F291F]/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div className="surface-cream rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 p-6 border-b border-[#DDD3BE]">
          <div>
            <h2 id="modal-title" className="font-display text-xl font-semibold text-[#11241C]">
              {title}
            </h2>
            {description && (
              <p className="text-sm text-[#52665C] mt-1">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-[#52665C] hover:text-[#11241C] hover:bg-[#EFE9DA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}
