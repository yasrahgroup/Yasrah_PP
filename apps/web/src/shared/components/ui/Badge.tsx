import { ReactNode } from 'react';

export type BadgeVariant = 'info' | 'success' | 'warning' | 'danger' | 'neutral';
export type BadgeSize = 'sm' | 'md' | 'lg';
export type BadgeStyle = 'solid' | 'outline' | 'subtle' | 'dot';

export interface BadgeProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, 'style'> {
  children?: ReactNode;
  label?: string;
  variant?: BadgeVariant;
  size?: BadgeSize;
  style?: BadgeStyle;
  dot?: boolean;
  className?: string;
  onClick?: () => void;
  removable?: boolean;
  onRemove?: () => void;
}

const variantStyles: Record<BadgeVariant, Record<BadgeStyle, string>> = {
  info: {
    solid: 'bg-[var(--color-status-info-text)] text-white',
    outline: 'border-[var(--color-status-info-text)] text-[var(--color-status-info-text)] bg-transparent',
    subtle: 'bg-[var(--color-status-info-bg)] text-[var(--color-status-info-text)] border-[var(--color-status-info-border)]',
    dot: 'bg-[var(--color-status-info-text)]',
  },
  success: {
    solid: 'bg-[var(--color-status-success-text)] text-white',
    outline: 'border-[var(--color-status-success-text)] text-[var(--color-status-success-text)] bg-transparent',
    subtle: 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)] border-[var(--color-status-success-border)]',
    dot: 'bg-[var(--color-status-success-text)]',
  },
  warning: {
    solid: 'bg-[var(--color-status-warning-text)] text-white',
    outline: 'border-[var(--color-status-warning-text)] text-[var(--color-status-warning-text)] bg-transparent',
    subtle: 'bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning-text)] border-[var(--color-status-warning-border)]',
    dot: 'bg-[var(--color-status-warning-text)]',
  },
  danger: {
    solid: 'bg-[var(--color-status-danger-text)] text-white',
    outline: 'border-[var(--color-status-danger-text)] text-[var(--color-status-danger-text)] bg-transparent',
    subtle: 'bg-[var(--color-status-danger-bg)] text-[var(--color-status-danger-text)] border-[var(--color-status-danger-border)]',
    dot: 'bg-[var(--color-status-danger-text)]',
  },
  neutral: {
    solid: 'bg-[var(--color-neutral-600)] text-white',
    outline: 'border-[var(--color-neutral-400)] text-[var(--color-neutral-600)] bg-transparent',
    subtle: 'bg-[var(--color-status-neutral-bg)] text-[var(--color-status-neutral-text)] border-[var(--color-status-neutral-border)]',
    dot: 'bg-[var(--color-neutral-500)]',
  },
};

const sizeStyles: Record<BadgeSize, string> = {
  sm: 'h-badge-sm px-badge-padding-x-sm text-caption gap-1',
  md: 'h-badge px-badge-padding-x text-caption gap-1.5',
  lg: 'px-badge-padding-x py-1 text-sm gap-2',
};

const dotSizeStyles: Record<BadgeSize, string> = {
  sm: 'w-badge-dot-size-sm h-badge-dot-size-sm',
  md: 'w-badge-dot-size-md h-badge-dot-size-md',
  lg: 'w-badge-dot-size-lg h-badge-dot-size-lg',
};

export function Badge({
  children,
  label,
  variant = 'neutral',
  size = 'md',
  style = 'subtle',
  dot = false,
  className = '',
  onClick,
  removable = false,
  onRemove,
  role,
  ...rest
}: BadgeProps) {
  const isInteractive = !!onClick;
  const isRemovable = removable && onRemove;
  const content = children ?? label;

  // Ensure interactive badges meet 44px touch target minimum
  const touchTargetClass = isInteractive ? `min-h-[var(--touch-target-min)] min-w-[var(--touch-target-min)]` : '';

  return (
    <span
      className={`
        inline-flex items-center font-medium rounded-full whitespace-nowrap shrink-0
        ${variantStyles[variant][style]}
        ${sizeStyles[size]}
        ${touchTargetClass}
        ${isInteractive ? 'cursor-pointer transition-colors hover:opacity-80 focus-ring' : ''}
        ${className}
      `}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      tabIndex={isInteractive ? 0 : undefined}
      role={role || (isInteractive ? 'button' : undefined)}
      {...rest}
    >
      {dot && <span className={`${dotSizeStyles[size]} rounded-full flex-shrink-0`} aria-hidden="true" />}
      {content}
      {isRemovable && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove?.();
          }}
          className="ml-1 p-0.5 rounded-full hover:bg-black/10 focus-ring"
          aria-label={`Remove ${content}`}
        >
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </span>
  );
}

export function CountBadge({ count, variant = 'info', size = 'sm', className }: { count: number; variant?: BadgeVariant; size?: BadgeSize; className?: string }) {
  if (count <= 0) return null;
  return <Badge variant={variant} size={size} style="solid" className={className}>{count}</Badge>;
}