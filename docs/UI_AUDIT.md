# Automated UI Audit Report (`docs/UI_AUDIT.md`)

> Generated in **UI Refresh Part 0** (`ui-p0`). Updated after **U7** with the final green before/after comparison.

---

## 1. Part 0 "Before" Baseline Summary

| Check | Scope | Result (Before) | Details |
| :--- | :--- | :--- | :--- |
| `npm run check:css-classes` | All `src/**/*.tsx` vs `src/**/*.css` | **FAILED (exit 1)** | **75** JSX class names with no CSS rule (`.modal-card`, `.modal-head`, `.icon-btn`, `.stack`, `.card`, `.pill`, `.kpi-grid`, etc.) |
| `npm run check:ui` | `src/roles`, `src/shared`, `src/admin` | **FAILED (exit 1)** | **93** files with **1,530** raw form elements (`input`, `select`, `textarea`, `button`, `dialog`) or disallowed inline styles |
| `npm run test:ui-audit` (Customer) | 17 routes × 2 locales (`390x844`) | **34 / 34** with violations | R2/R3/R5/R7/R9 violations across legacy controls & contrast/labels |
| `npm run test:ui-audit` (Shopkeeper) | 8 routes × 3 viewports × 2 locales | **48 / 48** with violations | R2/R3/R5/R7/R9 violations (`Edit` modal, unstyled inputs/buttons, `bps` text) |
| `npm run test:ui-audit` (Wholesaler) | 8 routes × 3 viewports × 2 locales | **48 / 48** with violations | R2/R3/R5/R7/R9 violations (raw inputs/selects, covered CTA, unstyled cards) |
| `npm run test:ui-audit` (Driver) | 5 routes × 1 viewport × 1 locale | **5 / 5** with violations | R2/R3/R7 violations |
| `npm run test:ui-audit` (Admin) | 11 modules × 2 viewports (`1280x800`, `1024x768`) | **22 / 22** with violations | R2/R3/R7 violations across admin tables & forms |

Full machine-readable findings are saved in [docs/UI_AUDIT_REPORT.json](file:///Users/macos/Malik/Parvinder/Malik-Codes/Ook%20Mart/docs/UI_AUDIT_REPORT.json).

---

## 2. Target Rules (R1 – R10)

- **R1**: No horizontal scrolling (`document.scrollWidth <= clientWidth`).
- **R2**: Every visible `input`, `select`, `textarea` has visible border, non-zero padding, height >= 44 px, font-size >= 16 px.
- **R3**: Every visible button has height >= 44 px (40 px compact tertiary) and horizontal padding >= 12 px.
- **R4**: Gap between adjacent buttons/chips >= 8 px; no button touches card edge (>= 12 px inside).
- **R5**: When scrolled to the end, no primary action or form field is covered by bottom navigation or sticky bar.
- **R6**: Every dialog/sheet/drawer has opaque background, stays inside viewport, close button >= 44 px, focus trap, Escape close, focus return.
- **R7**: `axe-core` (`wcag2a`, `wcag2aa`) reports zero critical or serious violations.
- **R8**: Zero console errors.
- **R9**: No visible `undefined`, `null`, `NaN`, `[object Object]`, `bps`, `OOKBIZ`, raw translation keys, or `Lorem`.
- **R10**: Images have explicit dimensions and non-missing `alt`.
