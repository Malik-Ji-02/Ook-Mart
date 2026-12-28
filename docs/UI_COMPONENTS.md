# Ook Mart UI Component Library (`src/ui/`)

All UI controls, forms, overlays, cards, and layout shells live in `src/ui/` and consume design tokens from `src/ui/tokens.css` and rules from `src/ui/components.css`.

## Tokens (`src/ui/tokens.css`)
- **Spacing**: `--space-1` (`4px`), `--space-2` (`8px`), `--space-3` (`12px`), `--space-4` (`16px`), `--space-6` (`24px`), `--space-8` (`32px`).
- **Radii**: `--radius-control` (`12px`), `--radius-card` (`16px`), `--radius-sheet` (`20px`), `--radius-pill` (`999px`).
- **Touch targets**: `--touch-min` (`44px`), `--touch-lg` (`48px`), `--nav-h` (`68px`).
- **Bottom safe padding**: `.ui-page` reserves `calc(var(--nav-h) + env(safe-area-inset-bottom) + var(--space-6))` so no interactive control is obscured by the mobile bottom bar.

## Components
- **Actions**: `Button` (`primary|secondary|ghost|danger`, `md|lg`, `loading`, `fullWidth`), `ButtonRow` (`12px` gap, stacks below `360px`), `IconButton` (`44x44px`).
- **Forms**: `FormField`, `TextField`, `NumberField` (`prefix`, `suffix`, `decimal`), `SelectField` (`44px+`, `16px` font), `TextArea`, `Checkbox`, `Switch`, `RadioCards`, `SegmentedControl`, `FormSection`, `FormGrid`.
- **Overlays**: `Modal` (portal on `document.body`, `<768px` bottom sheet, `>=768px` centered `560px` dialog, focus trap, Escape close, scroll lock, focus restore), `Drawer`, `ConfirmDialog`, `Toast`.
- **Display & Data**: `Card`, `KpiCard`, `StatGrid`, `Badge`, `Chip`, `Tabs`, `PageHeader`, `EmptyState`, `ErrorState`, `Skeleton`, `SkeletonCard`, `Stepper`, `QtyStepper`, `StickyActionBar`, `ProductCard`, `OrderCard`, `Avatar`, `DataTable`.

## Development Gallery
- Available only in development at `/#/dev/ui-gallery` (`import.meta.env.DEV`).
