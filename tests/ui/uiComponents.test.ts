import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const UI_DIR = path.join(process.cwd(), 'src', 'ui');

test('U1: tokens.css defines required spacing, radii, typography, and touch tokens', () => {
  const tokens = fs.readFileSync(path.join(UI_DIR, 'tokens.css'), 'utf8');
  for (const tok of [
    '--brand-primary:',
    '--space-1: 4px',
    '--space-2: 8px',
    '--space-3: 12px',
    '--space-4: 16px',
    '--space-6: 24px',
    '--space-8: 32px',
    '--radius-control: 12px',
    '--radius-card: 16px',
    '--radius-sheet: 20px',
    '--radius-pill: 999px',
    '--touch-min: 44px',
    '--nav-h:',
  ]) {
    assert.ok(tokens.includes(tok), `Missing token ${tok} in src/ui/tokens.css`);
  }
});

test('U1: src/ui/index.ts exports every required design system component', () => {
  const barrel = [
    fs.readFileSync(path.join(UI_DIR, 'Button.tsx'), 'utf8'),
    fs.readFileSync(path.join(UI_DIR, 'FormControls.tsx'), 'utf8'),
    fs.readFileSync(path.join(UI_DIR, 'Overlay.tsx'), 'utf8'),
    fs.readFileSync(path.join(UI_DIR, 'Display.tsx'), 'utf8'),
  ].join('\n');

  for (const sym of [
    'export function Button(',
    'export function ButtonRow(',
    'export function IconButton(',
    'export function FormField(',
    'export function TextField(',
    'export function NumberField(',
    'export function SelectField(',
    'export function TextArea(',
    'export function Checkbox(',
    'export function Switch(',
    'export function RadioCards<',
    'export function SegmentedControl<',
    'export function FormSection(',
    'export function FormGrid(',
    'export function Modal(',
    'export function Drawer(',
    'export function ConfirmDialog(',
    'export function Toast(',
    'export function Card(',
    'export function KpiCard(',
    'export function StatGrid(',
    'export function Chip(',
    'export function Badge(',
    'export function Tabs<',
    'export function PageHeader(',
    'export function EmptyState(',
    'export function ErrorState(',
    'export function Skeleton(',
    'export function SkeletonCard(',
    'export function Stepper(',
    'export function QtyStepper(',
    'export function StickyActionBar(',
    'export function ProductCard(',
    'export function OrderCard(',
    'export function Avatar(',
    'export function DataTable<',
  ]) {
    assert.ok(barrel.includes(sym), `Missing component ${sym}`);
  }
});

test('U1: every ui-* class used in src/ui/*.tsx has a rule in src/ui/components.css', () => {
  const css = fs.readFileSync(path.join(UI_DIR, 'components.css'), 'utf8');
  const tsxFiles = fs.readdirSync(UI_DIR).filter((f) => f.endsWith('.tsx'));
  const re = /['"`](ui-[a-z0-9-]+)['"`]/g;
  for (const f of tsxFiles) {
    const src = fs.readFileSync(path.join(UI_DIR, f), 'utf8');
    let m: RegExpExecArray | null;
    while ((m = re.exec(src)) !== null) {
      const ctx = src.slice(Math.max(0, m.index - 16), m.index);
      if (ctx.includes('data-testid')) continue;
      assert.ok(css.includes(`.${m[1]}`), `Class .${m[1]} used in ${f} missing in components.css`);
    }
  }
});
