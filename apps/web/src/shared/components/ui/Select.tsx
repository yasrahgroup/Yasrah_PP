import { forwardRef, SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  helperText?: string;
  error?: string;
  required?: boolean;
  placeholder?: string;
  options: SelectOption[];
  leftIcon?: React.ReactNode;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, helperText, error, required, placeholder, options, leftIcon, className = '', id, ...props }, ref) => {
    const selectId = id || `select-${Math.random().toString(36).slice(2, 9)}`;
    const errorId = `${selectId}-error`;
    const helperId = `${selectId}-helper`;
    const hasError = !!error;
    const hasHelper = !!helperText && !hasError;

    const describedBy = [hasError && errorId, hasHelper && helperId].filter(Boolean).join(' ') || undefined;

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={selectId} className="label">
            {label}
            {required && <span className="text-[var(--color-status-danger-text)] ml-1" aria-hidden="true">*</span>}
          </label>
        )}
        <div className="relative">
          {leftIcon && (
            <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-[var(--color-text-muted)]" aria-hidden="true">
              {leftIcon}
            </div>
          )}
          <select
            ref={ref}
            id={selectId}
            className={`input w-full appearance-none ${leftIcon ? 'pl-10' : ''} pr-10 ${hasError ? 'input-error' : ''} ${className}`}
            aria-invalid={hasError}
            aria-describedby={describedBy}
            aria-required={required}
            aria-label={label || undefined}
            {...props}
          >
            {placeholder && <option value="">{placeholder}</option>}
            {options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))}
          </select>
          <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-[var(--color-text-muted)]" aria-hidden="true">
            <ChevronDown className="w-4 h-4" />
          </div>
        </div>
        {hasError && (
          <p id={errorId} className="mt-1.5 text-sm text-[var(--color-status-danger-text)]" role="alert" aria-live="polite">
            {error}
          </p>
        )}
        {hasHelper && (
          <p id={helperId} className="mt-1.5 text-sm text-[var(--color-text-muted)]">
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Select.displayName = 'Select';

// MultiSelect component for multiple selections
export interface MultiSelectProps {
  label?: string;
  helperText?: string;
  error?: string;
  required?: boolean;
  options: SelectOption[];
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  maxDisplay?: number;
  className?: string;
}

export function MultiSelect({
  label,
  helperText,
  error,
  required,
  options,
  value,
  onChange,
  placeholder = 'Select options...',
  maxDisplay = 3,
  className = '',
}: MultiSelectProps) {
  const selectId = `multiselect-${Math.random().toString(36).slice(2, 9)}`;
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredOptions = options.filter(opt =>
    opt.label.toLowerCase().includes(searchQuery.toLowerCase()) &&
    !value.includes(opt.value)
  );

  const handleToggle = (optionValue: string) => {
    if (value.includes(optionValue)) {
      onChange(value.filter(v => v !== optionValue));
    } else {
      onChange([...value, optionValue]);
    }
  };

  const handleRemove = (optionValue: string) => {
    onChange(value.filter(v => v !== optionValue));
  };

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={selectId} className="label">
          {label}
          {required && <span className="text-[var(--color-status-danger-text)] ml-1" aria-hidden="true">*</span>}
        </label>
      )}
      <div className="relative">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`input w-full text-left justify-between ${error ? 'input-error' : ''} ${className}`}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-label={label}
        >
          <div className="flex flex-wrap gap-1.5 flex-1">
            {value.length === 0 ? (
              <span className="text-[var(--color-text-muted)]">{placeholder}</span>
            ) : (
              value.slice(0, maxDisplay).map(v => {
                const opt = options.find(o => o.value === v);
                return (
                  <span key={v} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--color-brand-primary-light)] text-[var(--color-brand-primary-text)] text-xs font-medium">
                    {opt?.label || v}
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); handleRemove(v); }}
                      className="ml-0.5 p-0.5 hover:bg-white/30 rounded"
                      aria-label={`Remove ${opt?.label || v}`}
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                  </span>
                );
              })
            )}
            {value.length > maxDisplay && (
              <span className="px-2 py-0.5 text-xs text-[var(--color-text-muted)]">
                +{value.length - maxDisplay} more
              </span>
            )}
          </div>
          <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>

        {isOpen && (
          <div className="absolute z-[var(--z-dropdown)] mt-1 w-full max-h-60 overflow-auto bg-[var(--color-bg-surface)] border border-[var(--color-border-default)] rounded-lg shadow-xl">
            <div className="p-2 border-b border-[var(--color-border-subtle)]">
              <input
                type="text"
                placeholder="Search options..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input w-full text-sm"
                autoFocus
              />
            </div>
            <div className="max-h-48 overflow-y-auto">
              {filteredOptions.length === 0 ? (
                <div className="p-4 text-center text-sm text-[var(--color-text-muted)]">
                  {value.length === options.length ? 'All options selected' : 'No matching options'}
                </div>
              ) : (
                <ul role="listbox" aria-label={label}>
                  {filteredOptions.map((opt) => (
                    <li key={opt.value} role="option" aria-selected={value.includes(opt.value)}>
                      <button
                        type="button"
                        onClick={() => handleToggle(opt.value)}
                        className={`w-full px-3 py-2 text-left text-sm flex items-center gap-2 ${value.includes(opt.value) ? 'bg-[var(--color-brand-primary-light)] text-[var(--color-brand-primary-text)]' : 'hover:bg-[var(--color-bg-primary)]'}`}
                        disabled={opt.disabled}
                      >
                        <span className={`w-4 h-4 rounded border-2 flex items-center justify-center ${value.includes(opt.value) ? 'bg-[var(--color-brand-primary)] border-[var(--color-brand-primary)]' : 'border-[var(--color-border-default)]'}`}>
                          {value.includes(opt.value) && (
                            <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                          )}
                        </span>
                        <span className="truncate">{opt.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
      {error && (
        <p className="mt-1.5 text-sm text-[var(--color-status-danger-text)]" role="alert" aria-live="polite">
          {error}
        </p>
      )}
      {helperText && !error && (
        <p className="mt-1.5 text-sm text-[var(--color-text-muted)]">{helperText}</p>
      )}
    </div>
  );
}

import { useState } from 'react';