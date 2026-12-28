import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg';
  iconLeft?: ReactNode;
  loading?: boolean;
  fullWidth?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  iconLeft,
  loading = false,
  fullWidth = false,
  disabled,
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  const classes = [
    'ui-btn',
    `ui-btn-${variant}`,
    size === 'lg' ? 'ui-btn-lg' : '',
    fullWidth ? 'ui-btn-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className="ui-spinner" aria-hidden="true" /> : iconLeft}
      <span>{children}</span>
    </button>
  );
}

export interface ButtonRowProps {
  children: ReactNode;
  align?: 'start' | 'end';
  className?: string;
}

export function ButtonRow({ children, align = 'end', className = '' }: ButtonRowProps) {
  return (
    <div className={['ui-btn-row', align === 'start' ? 'ui-btn-row-start' : '', className].filter(Boolean).join(' ')}>
      {children}
    </div>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  children: ReactNode;
}

export function IconButton({ label, children, className = '', type = 'button', ...rest }: IconButtonProps) {
  return (
    <button type={type} aria-label={label} title={label} className={['ui-icon-btn', className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </button>
  );
}
