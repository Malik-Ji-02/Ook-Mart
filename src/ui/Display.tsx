import { useState, type ReactNode } from 'react';
import { Button, ButtonRow, IconButton } from './Button';

export function Card({ children, className = '', testId }: { children: ReactNode; className?: string; testId?: string }) {
  return (
    <div className={['ui-card', className].filter(Boolean).join(' ')} data-testid={testId}>
      {children}
    </div>
  );
}

export function KpiCard({ label, value, hint, testId }: { label: string; value: string | number; hint?: string; testId?: string }) {
  return (
    <Card testId={testId}>
      <div className="ui-kpi-label">{label}</div>
      <div className="ui-kpi-value">{value}</div>
      {hint && <div className="ui-field-hint">{hint}</div>}
    </Card>
  );
}

export function StatGrid({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <div className="ui-stat-grid" data-testid={testId}>
      {children}
    </div>
  );
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info' }) {
  return <span className={['ui-badge', tone !== 'neutral' ? `ui-badge-${tone}` : ''].filter(Boolean).join(' ')}>{children}</span>;
}

export function Chip({ active = false, onClick, children, testId, role, ariaSelected }: { active?: boolean; onClick?: () => void; children: ReactNode; testId?: string; role?: string; ariaSelected?: boolean }) {
  return (
    <button
      type="button"
      role={role}
      aria-selected={ariaSelected}
      onClick={onClick}
      data-testid={testId}
      className={['ui-chip', active ? 'ui-chip-active' : ''].filter(Boolean).join(' ')}
    >
      {children}
    </button>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (v: T) => void;
  items: Array<{ value: T; label: string; testId?: string }>;
}) {
  return (
    <div className="ui-tabs" role="tablist">
      {items.map((it) => (
        <Chip key={it.value} role="tab" ariaSelected={value === it.value} active={value === it.value} onClick={() => onChange(it.value)} testId={it.testId}>
          {it.label}
        </Chip>
      ))}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <header className="ui-page-header">
      <div>
        <h1 className="ui-page-title">{title}</h1>
        {subtitle && <p className="ui-page-sub">{subtitle}</p>}
      </div>
      {actions && <div>{actions}</div>}
    </header>
  );
}

export function EmptyState({ icon, title, message, action }: { icon?: ReactNode; title: string; message?: string; action?: ReactNode }) {
  return (
    <div className="ui-state-box">
      {icon}
      <h2 className="ui-modal-title">{title}</h2>
      {message && <p className="ui-page-sub">{message}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry, retryLabel = 'Retry' }: { message: string; onRetry?: () => void; retryLabel?: string }) {
  return (
    <div className="ui-state-box" role="alert">
      <div className="ui-field-error">{message}</div>
      {onRetry && <Button variant="secondary" onClick={onRetry}>{retryLabel}</Button>}
    </div>
  );
}

export function Skeleton({ height = 16 }: { height?: number }) {
  return <div className="ui-skeleton" style={{ height: `${height}px` }} aria-hidden="true" />;
}

export function SkeletonCard() {
  return (
    <Card className="ui-stack-sm">
      <Skeleton height={110} />
      <Skeleton height={18} />
      <Skeleton height={14} />
    </Card>
  );
}

export function Stepper({ step, steps }: { step: number; steps: string[] }) {
  return (
    <div className="ui-stepper" aria-label={`Step ${step + 1} of ${steps.length}`}>
      {steps.map((label, idx) => (
        <Badge key={label} tone={idx === step ? 'info' : idx < step ? 'success' : 'neutral'}>
          {idx + 1}. {label}
        </Badge>
      ))}
    </div>
  );
}

export function QtyStepper({
  value,
  min = 0,
  max = 9999,
  onChange,
  testIdPrefix,
}: {
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
  testIdPrefix?: string;
}) {
  return (
    <div className="ui-qty-stepper">
      <IconButton label="Decrease quantity" disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
        −
      </IconButton>
      <input
        type="number"
        inputMode="numeric"
        className="ui-qty-input"
        aria-label="Quantity"
        min={min}
        max={max}
        value={value}
        data-testid={testIdPrefix}
        onChange={(e) => {
          const parsed = Math.floor(Number(e.target.value) || 0);
          onChange(Math.min(max, Math.max(min, parsed)));
        }}
      />
      <IconButton label="Increase quantity" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
        +
      </IconButton>
    </div>
  );
}

export function StickyActionBar({ left, children }: { left?: ReactNode; children: ReactNode }) {
  return (
    <div className="ui-sticky-bar">
      <ButtonRow>
        {left}
        {children}
      </ButtonRow>
    </div>
  );
}

export function ProductCard({
  title,
  subtitle,
  priceText,
  mrpText,
  imageUrl,
  badge,
  action,
  testId,
}: {
  title: string;
  subtitle: string;
  priceText: string;
  mrpText?: string | null;
  imageUrl?: string | null;
  badge?: ReactNode;
  action?: ReactNode;
  testId?: string;
}) {
  const initials = title.trim().slice(0, 2).toUpperCase() || 'OK';
  return (
    <Card className="ui-stack-sm" testId={testId}>
      <div className="ui-product-media">
        {imageUrl ? (
          <img src={imageUrl} alt={title} width={300} height={132} />
        ) : (
          <span className="ui-product-placeholder" aria-hidden="true">{initials}</span>
        )}
      </div>
      {badge}
      <div className="ui-field-label ui-clamp-2">{title}</div>
      <div className="ui-field-hint">{subtitle}</div>
      <div>
        <strong>{priceText}</strong>{' '}
        {mrpText && <span className="ui-field-hint"><del>{mrpText}</del></span>}
      </div>
      {action}
    </Card>
  );
}

export function OrderCard({
  title,
  subtitle,
  status,
  totalText,
  actions,
  onClick,
  testId,
}: {
  title: string;
  subtitle: string;
  status: ReactNode;
  totalText: string;
  actions?: ReactNode;
  onClick?: () => void;
  testId?: string;
}) {
  return (
    <Card className="ui-stack-sm" testId={testId}>
      <div onClick={onClick}>
        <div className="ui-field-label">{title}</div>
        <div className="ui-field-hint">{subtitle}</div>
      </div>
      <div className="ui-btn-row ui-btn-row-start">
        {status}
        <strong>{totalText}</strong>
      </div>
      {actions}
    </Card>
  );
}

export function Avatar({ initials, label }: { initials: string; label?: string }) {
  return <span className="ui-avatar" aria-label={label || initials}>{initials}</span>;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  emptyMessage = 'No records found.',
}: {
  columns: Array<{ key: string; header: string; render: (row: T) => ReactNode; sortValue?: (row: T) => string | number }>;
  rows: T[];
  rowKey: (row: T) => string;
  emptyMessage?: string;
}) {
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [asc, setAsc] = useState(true);

  const sorted = [...rows];
  const colDef = columns.find((c) => c.key === sortCol);
  if (colDef?.sortValue) {
    sorted.sort((a, b) => {
      const av = colDef.sortValue!(a);
      const bv = colDef.sortValue!(b);
      if (av === bv) return 0;
      const cmp = av < bv ? -1 : 1;
      return asc ? cmp : -cmp;
    });
  }

  if (rows.length === 0) return <EmptyState title={emptyMessage} />;

  return (
    <div className="ui-table-wrap">
      <table className="ui-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key}>
                {c.sortValue ? (
                  <button
                    type="button"
                    className="ui-btn ui-btn-ghost"
                    onClick={() => {
                      if (sortCol === c.key) setAsc((v) => !v);
                      else { setSortCol(c.key); setAsc(true); }
                    }}
                  >
                    {c.header}
                  </button>
                ) : (
                  c.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={rowKey(r)}>
              {columns.map((c) => (
                <td key={c.key}>{c.render(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
