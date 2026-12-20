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
    container: 'bg-info-soft border-info/30 text-ink',
    icon: <Info className="w-5 h-5 text-info shrink-0 mt-0.5" aria-hidden="true" />,
    titleColor: 'text-ink',
    bodyColor: 'text-ink-2',
  },
  warning: {
    container: 'bg-warning-soft border-warning/35 text-ink',
    icon: <AlertTriangle className="w-5 h-5 text-warning shrink-0 mt-0.5" aria-hidden="true" />,
    titleColor: 'text-ink',
    bodyColor: 'text-ink-2',
  },
  error: {
    container: 'bg-danger-soft border-danger/35 text-ink',
    icon: <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" aria-hidden="true" />,
    titleColor: 'text-danger',
    bodyColor: 'text-ink',
  },
  success: {
    container: 'bg-success-soft border-success/35 text-ink',
    icon: <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" aria-hidden="true" />,
    titleColor: 'text-success',
    bodyColor: 'text-ink',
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
      className={`animate-panel-enter p-4 rounded-xl border flex items-start gap-3 ${config.container} ${className}`}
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
          className="btn-press min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-ink-muted hover-surface rounded-lg p-1 shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
