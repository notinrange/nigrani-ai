import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const variantStyles = {
  primary:
    'bg-accent text-on-accent hover-accent border border-transparent font-medium',
  secondary:
    'bg-surface text-ink border border-line-strong hover-surface font-medium',
  outline:
    'bg-surface text-ink border border-line-strong hover-surface font-medium',
  danger:
    'bg-danger text-paper border border-transparent font-medium',
  ghost:
    'bg-transparent text-ink-2 hover-underline-link border border-transparent font-medium',
};

const sizeStyles = {
  sm: 'min-h-[44px] px-3.5 py-2 text-sm rounded-lg gap-1.5',
  md: 'min-h-[44px] px-4 py-2.5 text-sm rounded-lg gap-2',
  lg: 'min-h-[48px] px-5 py-3 text-base rounded-lg gap-2.5',
};

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  disabled,
  className = '',
  ...props
}) => {
  return (
    <button
      disabled={disabled || isLoading}
      className={`btn-press inline-flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-2 select-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none text-current shrink-0" aria-hidden="true" />
      ) : (
        leftIcon
      )}
      <span>{children}</span>
      {!isLoading && rightIcon}
    </button>
  );
};
