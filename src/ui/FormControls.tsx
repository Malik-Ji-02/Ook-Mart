import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  children: ReactNode;
}

export function FormField({ label, htmlFor, hint, error, required, children }: FormFieldProps) {
  return (
    <div className="ui-field">
      <label className="ui-field-label" htmlFor={htmlFor}>
        {label}
        {required && <span className="ui-field-req" aria-hidden="true">*</span>}
      </label>
      {children}
      {hint && !error && <div className="ui-field-hint">{hint}</div>}
      {error && (
        <div className="ui-field-error" role="alert">
          <span aria-hidden="true">⚠</span>
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string | null;
  prefix?: string;
  suffix?: string;
}

export function TextField({ label, hint, error, prefix, suffix, id, className = '', required, ...rest }: TextFieldProps) {
  const autoId = useId();
  const fieldId = id || autoId;
  const errId = error ? `${fieldId}-err` : undefined;
  return (
    <FormField label={label} htmlFor={fieldId} hint={hint} error={error} required={required}>
      <div className="ui-input-wrap">
        {prefix && <span className="ui-input-prefix" aria-hidden="true">{prefix}</span>}
        <input
          id={fieldId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={errId}
          className={[
            'ui-control',
            prefix ? 'ui-control-has-prefix' : '',
            suffix ? 'ui-control-has-suffix' : '',
            error ? 'ui-control-invalid' : '',
            className,
          ].filter(Boolean).join(' ')}
          {...rest}
        />
        {suffix && <span className="ui-input-suffix" aria-hidden="true">{suffix}</span>}
      </div>
    </FormField>
  );
}

export interface NumberFieldProps extends Omit<TextFieldProps, 'type'> {
  decimal?: boolean;
}

export function NumberField({ decimal = false, inputMode, ...rest }: NumberFieldProps) {
  return <TextField type="number" inputMode={inputMode || (decimal ? 'decimal' : 'numeric')} {...rest} />;
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  hint?: string;
  error?: string | null;
  options: SelectOption[];
}

export function SelectField({ label, hint, error, options, id, required, className = '', ...rest }: SelectFieldProps) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <FormField label={label} htmlFor={fieldId} hint={hint} error={error} required={required}>
      <div className="ui-input-wrap">
        <select
          id={fieldId}
          required={required}
          aria-invalid={error ? true : undefined}
          className={['ui-control', 'ui-control-has-suffix', error ? 'ui-control-invalid' : '', className].filter(Boolean).join(' ')}
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="ui-select-chevron" aria-hidden="true">▾</span>
      </div>
    </FormField>
  );
}

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  hint?: string;
  error?: string | null;
}

export function TextArea({ label, hint, error, id, required, className = '', ...rest }: TextAreaProps) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <FormField label={label} htmlFor={fieldId} hint={hint} error={error} required={required}>
      <textarea
        id={fieldId}
        required={required}
        aria-invalid={error ? true : undefined}
        className={['ui-control', 'ui-textarea', error ? 'ui-control-invalid' : '', className].filter(Boolean).join(' ')}
        {...rest}
      />
    </FormField>
  );
}

export function Checkbox({ label, hint, checked, onChange, testId }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; testId?: string }) {
  return (
    <label className="ui-check-row ui-check-row-start">
      <input type="checkbox" className="ui-check-input" checked={checked} onChange={(e) => onChange(e.target.checked)} data-testid={testId} />
      <div>
        <div className="ui-field-label">{label}</div>
        {hint && <div className="ui-field-hint">{hint}</div>}
      </div>
    </label>
  );
}

export function Switch({ label, hint, checked, onChange, testId }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; testId?: string }) {
  return (
    <label className="ui-check-row">
      <div>
        <div className="ui-field-label">{label}</div>
        {hint && <div className="ui-field-hint">{hint}</div>}
      </div>
      <input type="checkbox" role="switch" aria-checked={checked} className="ui-sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} data-testid={testId} />
      <span className={['ui-switch-track', checked ? 'ui-switch-track-on' : ''].filter(Boolean).join(' ')} aria-hidden="true">
        <span className="ui-switch-thumb" />
      </span>
    </label>
  );
}

export function RadioCards<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; title: string; subtitle?: string; disabled?: boolean; testId?: string }>;
}) {
  return (
    <div className="ui-radio-cards" role="radiogroup">
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={o.disabled}
            data-testid={o.testId}
            className={['ui-radio-card', active ? 'ui-radio-card-active' : ''].filter(Boolean).join(' ')}
            onClick={() => onChange(o.value)}
          >
            <div>
              <div className="ui-field-label">{o.title}</div>
              {o.subtitle && <div className="ui-field-hint">{o.subtitle}</div>}
            </div>
          </button>
        );
      })}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  testId,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string; testId?: string }>;
  testId?: string;
}) {
  return (
    <div className="ui-segmented" role="tablist" data-testid={testId}>
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={o.testId}
            className={['ui-segmented-btn', active ? 'ui-segmented-btn-active' : ''].filter(Boolean).join(' ')}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function FormSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="ui-card ui-stack">
      <div>
        <h3 className="ui-modal-title">{title}</h3>
        {description && <p className="ui-field-hint">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export function FormGrid({ cols = 2, children }: { cols?: 1 | 2; children: ReactNode }) {
  return <div className={['ui-form-grid', cols === 2 ? 'ui-form-grid-2' : ''].filter(Boolean).join(' ')}>{children}</div>;
}
