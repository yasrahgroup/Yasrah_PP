import { forwardRef, ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'success' | 'ghost' | 'outline';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary: 'bg-[var(--color-brand-primary)] text-white hover:bg-[var(--color-brand-primary-hover)] focus-visible:ring-[var(--color-brand-primary)]',
  secondary: 'border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-primary)] focus-visible:ring-[var(--color-neutral-400)]',
  danger: 'bg-[var(--color-status-danger-text)] text-white hover:bg-[var(--color-status-danger-text)/90] focus-visible:ring-[var(--color-status-danger-text)]',
  success: 'bg-[var(--color-status-success-text)] text-white hover:bg-[var(--color-status-success-text)/90] focus-visible:ring-[var(--color-status-success-text)]',
  ghost: 'bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-primary)] hover:text-[var(--color-text-primary)] focus-visible:ring-[var(--color-neutral-400)]',
  outline: 'border border-[var(--color-border-default)] bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-bg-primary)] focus-visible:ring-[var(--color-neutral-400)]',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-btn-sm px-3 text-xs',
  md: 'h-btn-md px-4 text-sm',
  lg: 'h-btn-lg px-6 text-base',
};

const iconSize: Record<ButtonSize, string> = {
  sm: 'w-icon-xs h-icon-xs',
  md: 'w-icon-sm h-icon-sm',
  lg: 'w-icon-md h-icon-md',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      isLoading = false,
      leftIcon,
      rightIcon,
      fullWidth = false,
      disabled,
      children,
      className = '',
      ...props
    },
    ref
  ) => {
    const isActuallyLoading = loading || isLoading;
    const isDisabled = disabled || isActuallyLoading;

    return (
      <button
        ref={ref}
        type={props.type || 'button'}
        disabled={isDisabled}
        className={`
          inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0
          font-semibold rounded-md transition-colors
          focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2
          disabled:opacity-50 disabled:cursor-not-allowed
          ${variantStyles[variant]}
          ${sizeStyles[size]}
          ${fullWidth ? 'w-full' : ''}
          ${className}
        `}
        aria-busy={loading}
        aria-disabled={isDisabled}
        aria-label={children ? undefined : ''}
        {...props}
      >
        {loading ? (
          <Loader2 className={`${iconSize[size]} animate-spin`} aria-hidden="true" />
        ) : (
          <>
            {leftIcon && <span className="flex-shrink-0" aria-hidden="true">{leftIcon}</span>}
            {children}
            {rightIcon && <span className="flex-shrink-0" aria-hidden="true">{rightIcon}</span>}
          </>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';