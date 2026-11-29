import { Minus, Plus, RotateCcw } from 'lucide-react';

export interface QuantityInputProps {
  value: number;
  onChange: (value: number) => void;
  label: string;
  unit: string;
  min?: number;
  max?: number;
  step?: number;
  error?: string;
  disabled?: boolean;
  required?: boolean;
  helperText?: string;
  /** Enables large touch buttons and quick stepper chips for shop-floor operators */
  touchControls?: boolean;
  /** Quick increment values shown as touch buttons (e.g. [1, 5, 10]) */
  quickSteps?: number[];
}

export function QuantityInput({
  value,
  onChange,
  label,
  unit,
  min = 0,
  max,
  step = 1,
  error,
  disabled = false,
  required = false,
  helperText,
  touchControls = true,
  quickSteps = [1, 5, 10],
}: QuantityInputProps) {
  const clamp = (val: number) => {
    let res = val;
    if (min !== undefined && res < min) res = min;
    if (max !== undefined && res > max) res = max;
    return res;
  };

  const handleIncrement = (amount: number) => {
    if (disabled) return;
    const next = clamp((value || 0) + amount);
    onChange(next);
  };

  const handleDecrement = (amount: number) => {
    if (disabled) return;
    const next = clamp((value || 0) - amount);
    onChange(next);
  };

  const handleReset = () => {
    if (disabled) return;
    onChange(min);
  };

  const handleSetMax = () => {
    if (disabled || max === undefined) return;
    onChange(max);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-sm font-semibold text-[var(--color-text-primary)]">
          {label}
          {required && <span className="text-[var(--color-status-danger-text)] ml-1">*</span>}
          <span className="ml-1.5 text-xs text-[var(--color-text-muted)] font-normal">({unit})</span>
        </label>
        {max !== undefined && (
          <span className="text-xs text-[var(--color-text-muted)] font-mono">
            Max: <strong className="text-[var(--color-text-secondary)]">{max} {unit}</strong>
          </span>
        )}
      </div>

      {touchControls ? (
        <div className="space-y-2">
          {/* Main Large Touch Control Bar (min 48px touch height) */}
          <div className="flex items-stretch rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] shadow-sm overflow-hidden focus-within:ring-2 focus-within:ring-[var(--color-brand-primary)]">
            <button
              type="button"
              onClick={() => handleDecrement(step)}
              disabled={disabled || (min !== undefined && value <= min)}
              className="w-12 sm:w-14 h-12 flex items-center justify-center bg-[var(--color-bg-primary)] hover:bg-[var(--color-bg-surface-hover)] active:bg-[var(--color-border-subtle)] text-[var(--color-text-primary)] disabled:opacity-40 disabled:cursor-not-allowed border-r border-[var(--color-border-default)] transition-colors select-none"
              aria-label={`Decrease ${label} by ${step}`}
            >
              <Minus className="w-5 h-5" />
            </button>

            <div className="relative flex-1 flex items-center justify-center">
              <input
                type="number"
                value={value}
                onChange={(e) => {
                  const val = e.target.value === '' ? 0 : Number(e.target.value);
                  onChange(clamp(val));
                }}
                min={min}
                max={max}
                step={step}
                disabled={disabled}
                required={required}
                className="w-full h-12 text-center text-lg sm:text-xl font-bold font-mono bg-transparent text-[var(--color-text-primary)] border-none focus:outline-none focus:ring-0 px-2"
                aria-label={label}
              />
              <span className="absolute right-3 text-xs font-semibold text-[var(--color-text-muted)] uppercase pointer-events-none">
                {unit}
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleIncrement(step)}
              disabled={disabled || (max !== undefined && value >= max)}
              className="w-12 sm:w-14 h-12 flex items-center justify-center bg-[var(--color-bg-primary)] hover:bg-[var(--color-bg-surface-hover)] active:bg-[var(--color-border-subtle)] text-[var(--color-text-primary)] disabled:opacity-40 disabled:cursor-not-allowed border-l border-[var(--color-border-default)] transition-colors select-none"
              aria-label={`Increase ${label} by ${step}`}
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>

          {/* Quick Increment Touch Chips for Factory Floor */}
          {!disabled && quickSteps.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] font-medium text-[var(--color-text-muted)] mr-1">Quick:</span>
              {quickSteps.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleIncrement(q)}
                  disabled={max !== undefined && value + q > max}
                  className="px-2.5 py-1 min-h-[32px] rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] hover:bg-[var(--color-border-subtle)] active:scale-95 text-xs font-semibold font-mono text-[var(--color-text-secondary)] disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  +{q}
                </button>
              ))}

              {max !== undefined && max > 0 && (
                <button
                  type="button"
                  onClick={handleSetMax}
                  disabled={value === max}
                  className="px-2.5 py-1 min-h-[32px] rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 active:scale-95 text-xs font-semibold text-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition ml-auto"
                >
                  Full ({max})
                </button>
              )}

              {value > min && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-2 py-1 min-h-[32px] rounded-lg text-xs text-[var(--color-text-muted)] hover:text-rose-600 hover:bg-rose-50 transition"
                  title="Reset to minimum"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="relative">
          <input
            type="number"
            value={value}
            onChange={(e) => {
              const val = e.target.value === '' ? 0 : Number(e.target.value);
              onChange(clamp(val));
            }}
            min={min}
            max={max}
            step={step}
            className={`input pr-16 ${error ? 'border-[var(--color-status-danger-text)] focus:ring-[var(--color-status-danger-text)]' : ''}`}
            disabled={disabled}
            required={required}
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] text-sm font-medium">
            {unit}
          </span>
        </div>
      )}

      {error && <p className="text-xs font-medium text-[var(--color-status-danger-text)]">{error}</p>}
      {helperText && !error && <p className="text-xs text-[var(--color-text-muted)]">{helperText}</p>}
    </div>
  );
}

export interface QuantityGroupProps {
  fields: {
    name: string;
    label: string;
    value: number;
    onChange: (name: string, value: number) => void;
    unit: string;
    min?: number;
    max?: number;
    error?: string;
    disabled?: boolean;
    required?: boolean;
    helperText?: string;
    quickSteps?: number[];
  }[];
  totalLabel?: string;
  totalValue?: number;
  totalUnit?: string;
}

export function QuantityGroup({ fields, totalLabel, totalValue, totalUnit }: QuantityGroupProps) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((field) => (
          <QuantityInput
            key={field.name}
            value={field.value}
            onChange={(val) => field.onChange(field.name, val)}
            label={field.label}
            unit={field.unit}
            min={field.min}
            max={field.max}
            error={field.error}
            disabled={field.disabled}
            required={field.required}
            helperText={field.helperText}
            quickSteps={field.quickSteps}
          />
        ))}
      </div>
      {totalLabel && totalValue !== undefined && (
        <div className="bg-[var(--color-status-info-bg)] border border-[var(--color-status-info-border)] rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[var(--color-status-info-text)]">{totalLabel}</span>
            <span className="text-lg font-bold font-mono text-[var(--color-status-info-text)]">
              {totalValue} {totalUnit || ''}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
