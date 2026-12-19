import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type AlertType = 'info' | 'warning' | 'error' | 'success';

interface AlertProps {
  type?: AlertType;
  title?: string;
  children: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const alertConfig: Record<
  AlertType,
  {
    container: string;
    icon: React.ReactNode;
    titleColor: string;
    bodyColor: string;
  }
> = {
  info: {
    container: 'bg-sky-50 border-sky-200 text-sky-900',
    icon: <Info className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />,
    titleColor: 'text-sky-900',
    bodyColor: 'text-sky-800',
  },
  warning: {
    container: 'bg-amber-50 border-amber-200 text-amber-900',
    icon: <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />,
    titleColor: 'text-amber-900',
    bodyColor: 'text-amber-800',
  },
  error: {
    container: 'bg-rose-50 border-rose-200 text-rose-900',
    icon: <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />,
    titleColor: 'text-rose-900',
    bodyColor: 'text-rose-800',
  },
  success: {
    container: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    icon: <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />,
    titleColor: 'text-emerald-900',
    bodyColor: 'text-emerald-800',
  },
};

export const Alert: React.FC<AlertProps> = ({
  type = 'info',
  title,
  children,
  onDismiss,
  className = '',
}) => {
  const config = alertConfig[type];

  const isUrgent = type === 'error' || type === 'warning';

  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      aria-live={isUrgent ? 'assertive' : 'polite'}
      aria-atomic="true"
      className={`p-4 rounded-xl border flex items-start gap-3.5 ${config.container} ${className}`}
    >
      {config.icon}
      <div className="flex-1 min-w-0 text-sm leading-relaxed break-words">
        {title && <h4 className={`font-semibold mb-1 ${config.titleColor}`}>{title}</h4>}
        <div className={config.bodyColor}>{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss alert"
          className="text-slate-400 hover:text-slate-600 rounded-lg p-1 shrink-0 transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
