import type { ReactNode } from 'react';
import { Controller, ControllerProps, FieldPath, FieldValues, FieldError, UseFormRegisterReturn } from 'react-hook-form';
import { useId, useState } from 'react';

interface RenderField<TValue = string | number | readonly string[] | undefined> {
  onChange: (value: TValue) => void;
  onBlur: () => void;
  value: TValue;
  error?: FieldError;
  ref: UseFormRegisterReturn['ref'];
  id?: string;
  'aria-describedby'?: string;
}

interface FormFieldProps<T extends FieldValues> extends Omit<ControllerProps<T>, 'name' | 'control' | 'render'> {
  name: FieldPath<T>;
  control: ControllerProps<T>['control'];
  label: string;
  error?: string;
  helperText?: string;
  required?: boolean;
  children: (field: RenderField) => ReactNode;
  className?: string;
}

export function FormField<T extends FieldValues>({
  name,
  control,
  label,
  error,
  helperText,
  required,
  children,
  className,
}: FormFieldProps<T>) {
  const fieldId = useId();
  const errorId = useId();
  const helperId = useId();

  const hasHelper = !!helperText;

  return (
    <div className={className}>
      <label htmlFor={fieldId} className="label">
        {label}
        {required && <span className="text-[var(--color-status-danger-text)] ml-1" aria-hidden="true">*</span>}
      </label>
      <Controller
        name={name}
        control={control}
        render={({ field, fieldState }) => {
          const resolvedError = error ?? fieldState.error?.message;
          const fieldDescribedBy = [
            resolvedError && errorId,
            hasHelper && helperId,
          ].filter(Boolean).join(' ') || undefined;

          return (
            <>
              {children({
                ...field,
                id: fieldId,
                'aria-describedby': fieldDescribedBy,
                onChange: field.onChange,
                onBlur: field.onBlur,
                error: fieldState.error,
                ref: field.ref,
              })}
              {resolvedError && (
                <p id={errorId} className="mt-1.5 text-sm text-[var(--color-status-danger-text)]" role="alert" aria-live="polite">
                  {resolvedError}
                </p>
              )}
              {hasHelper && (
                <p id={helperId} className="mt-1.5 text-sm text-[var(--color-text-muted)]">
                  {helperText}
                </p>
              )}
            </>
          );
        }}
      />
    </div>
  );
}

interface BaseInputFieldProps<T extends FieldValues> extends Omit<FormFieldProps<T>, 'children'> {
  type?: string;
  placeholder?: string;
  disabled?: boolean;
  searchable?: boolean;
}

export function InputField<T extends FieldValues>({
  name,
  control,
  label,
  type = 'text',
  placeholder,
  required,
  className,
  error,
  helperText,
  disabled,
}: BaseInputFieldProps<T>) {
  return (
    <FormField
      name={name}
      control={control}
      label={label}
      required={required}
      error={error}
      helperText={helperText}
      className={className}
    >
      {({ id, 'aria-describedby': describedBy, onChange, onBlur, value, error: fieldError, ref }) => (
        <input
          id={id}
          type={type}
          className={`input ${fieldError || error ? 'input-error' : ''}`}
          placeholder={placeholder}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          disabled={disabled}
          ref={ref}
          aria-invalid={!!(fieldError || error)}
          aria-describedby={describedBy}
        />
      )}
    </FormField>
  );
}

export function SelectField<T extends FieldValues>({
  name,
  control,
  label,
  options,
  required,
  placeholder,
  className,
  error,
  helperText,
  disabled,
  searchable = false,
}: Omit<BaseInputFieldProps<T>, 'type'> & { options: { value: string; label: string }[] }) {
  const [searchText, setSearchText] = useState('');

  return (
    <FormField
      name={name}
      control={control}
      label={label}
      required={required}
      error={error}
      helperText={helperText}
      className={className}
    >
      {({ id, 'aria-describedby': describedBy, onChange, onBlur, value, error: fieldError, ref }) =>
        searchable ? (
          <>
            <input
              id={id}
              type="text"
              list={`${id}-options`}
              className={`input ${fieldError || error ? 'input-error' : ''}`}
              placeholder={placeholder || 'Search and select...'}
              value={searchText || options.find((opt) => opt.value === value)?.label || ''}
              onChange={(event) => {
                const nextText = event.target.value;
                setSearchText(nextText);
                const exactMatch = options.find((opt) => opt.label === nextText);
                if (exactMatch) onChange(exactMatch.value);
                else if (!nextText) onChange('');
              }}
              onBlur={onBlur}
              disabled={disabled}
              ref={ref}
              aria-invalid={!!(fieldError || error)}
              aria-describedby={describedBy}
            />
            <datalist id={`${id}-options`}>
              {options.map((opt) => (
                <option key={opt.value} value={opt.label} />
              ))}
            </datalist>
          </>
        ) : (
          <select
            id={id}
            className={`input ${fieldError || error ? 'input-error' : ''}`}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
            disabled={disabled}
            ref={ref}
            aria-invalid={!!(fieldError || error)}
            aria-describedby={describedBy}
          >
            <option value="">{placeholder || 'Select...'}</option>
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )
      }
    </FormField>
  );
}

export function TextAreaField<T extends FieldValues>({
  name,
  control,
  label,
  required,
  placeholder,
  rows = 3,
  className,
  error,
  helperText,
  disabled,
}: Omit<BaseInputFieldProps<T>, 'type'> & { rows?: number }) {
  return (
    <FormField
      name={name}
      control={control}
      label={label}
      required={required}
      error={error}
      helperText={helperText}
      className={className}
    >
      {({ id, 'aria-describedby': describedBy, onChange, onBlur, value, error: fieldError, ref }) => (
        <textarea
          id={id}
          className={`input ${fieldError || error ? 'input-error' : ''}`}
          placeholder={placeholder}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          rows={rows}
          disabled={disabled}
          ref={ref}
          aria-invalid={!!(fieldError || error)}
          aria-describedby={describedBy}
        />
      )}
    </FormField>
  );
}

export function NumberField<T extends FieldValues>({
  name,
  control,
  label,
  required,
  placeholder,
  min,
  max,
  step,
  className,
  error,
  helperText,
  disabled,
}: Omit<BaseInputFieldProps<T>, 'type'> & { min?: number; max?: number; step?: number }) {
  return (
    <FormField
      name={name}
      control={control}
      label={label}
      required={required}
      error={error}
      helperText={helperText}
      className={className}
    >
      {({ id, 'aria-describedby': describedBy, onChange, onBlur, value, error: fieldError, ref }) => (
        <input
          id={id}
          type="number"
          className={`input ${fieldError || error ? 'input-error' : ''}`}
          placeholder={placeholder}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          onBlur={onBlur}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          ref={ref}
          aria-invalid={!!(fieldError || error)}
          aria-describedby={describedBy}
        />
      )}
    </FormField>
  );
}