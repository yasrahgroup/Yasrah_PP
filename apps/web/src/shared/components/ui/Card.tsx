import { ReactNode } from 'react';

export type CardVariant = 'default' | 'outlined' | 'elevated' | 'filled';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

interface CardProps {
  children: ReactNode;
  variant?: CardVariant;
  padding?: CardPadding;
  className?: string;
  onClick?: () => void;
  hoverable?: boolean;
  header?: ReactNode;
  footer?: ReactNode;
  divider?: boolean;
}

const variantStyles: Record<CardVariant, string> = {
  default: 'bg-[var(--color-bg-surface)] border border-[var(--color-border-subtle)] shadow-sm',
  outlined: 'bg-[var(--color-bg-surface)] border-2 border-[var(--color-border-default)]',
  elevated: 'bg-[var(--color-bg-surface)] border border-[var(--color-border-subtle)] shadow-md',
  filled: 'bg-[var(--color-bg-primary)] border border-[var(--color-border-subtle)]',
};

const paddingStyles: Record<CardPadding, string> = {
  none: '',
  sm: 'p-[var(--card-padding-sm)]',
  md: 'p-[var(--card-padding)]',
  lg: 'p-8',
};

export function Card({
  children,
  variant = 'default',
  padding = 'md',
  className = '',
  onClick,
  hoverable = false,
  header,
  footer,
  divider = false,
}: CardProps) {
  // Ensure clickable cards meet 44px touch target minimum
  const touchTargetClass = onClick || hoverable ? `min-h-[var(--touch-target-min)] min-w-[var(--touch-target-min)]` : '';

  return (
    <div
      className={`
        rounded-xl ${variantStyles[variant]} ${paddingStyles[padding]}
        ${touchTargetClass}
        ${onClick || hoverable ? 'transition-all duration-200 cursor-pointer' : ''}
        ${hoverable ? 'hover:shadow-lg hover:-translate-y-0.5' : ''}
        ${className}
      `}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
    >
      {header && (
        <div className={`mb-4 ${padding !== 'none' ? '' : '-mx-6 -mt-6 px-6 pt-6'} ${divider ? 'border-b border-[var(--color-border-subtle)] pb-4' : ''}`}>
          {header}
        </div>
      )}
      <div>{children}</div>
      {footer && (
        <div className={`mt-4 ${padding !== 'none' ? '' : '-mx-6 -mb-6 px-6 pb-6'} ${divider ? 'border-t border-[var(--color-border-subtle)] pt-4' : ''}`}>
          {footer}
        </div>
      )}
    </div>
  );
}

export interface CardHeaderProps {
  title: string;
  description?: string;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function CardHeader({ title, description, action, children, className = '' }: CardHeaderProps) {
  const rightElement = action || children;

  return (
    <div className={`flex items-start justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <h3 className="text-heading-md text-[var(--color-text-primary)] truncate">{title}</h3>
        {description && <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{description}</p>}
      </div>
      {rightElement && <div className="flex-shrink-0">{rightElement}</div>}
    </div>
  );
}

export interface CardFooterProps {
  children: ReactNode;
  className?: string;
  align?: 'start' | 'center' | 'end' | 'between';
}

export function CardFooter({ children, className = '', align = 'end' }: CardFooterProps) {
  const alignStyles = {
    start: 'justify-start',
    center: 'justify-center',
    end: 'justify-end',
    between: 'justify-between',
  };

  return (
    <div className={`flex items-center gap-3 ${alignStyles[align]} ${className}`}>
      {children}
    </div>
  );
}