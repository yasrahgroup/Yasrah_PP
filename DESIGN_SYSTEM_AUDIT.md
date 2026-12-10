# Phase 1B Design System Consolidation - Audit Report

**Date:** 2026-12-08  
**Project:** YASRAH Glass Manufacturing ERP  
**Scope:** Frontend design system audit for token consistency

---

## Executive Summary

The YasrahDesign token system (`apps/web/src/shared/styles/tokens.css`) is **comprehensive and well-structured** with 746 lines covering:
- Color system (brand, neutral, status, sidebar, dark theme)
- Spacing, typography, border radius, shadows, transitions
- Z-index, breakpoints, component-specific tokens
- Focus visible, reduced motion, high contrast, print, shop-floor modes

**Tailwind config** correctly maps CSS variables to utilities. **Shared UI components** (Button, Input, Card, Badge, Modal, Toast, etc.) **already use design tokens extensively** via CSS variable references in className strings.

**Key Finding:** The design system is **largely consistent** but has **isolated hardcoded Tailwind values** in layout components (Sidebar, Topbar) and some utility components that should be migrated to design tokens for full consistency.

---

## Audit Results by Component

### ✅ Shared UI Components (Consistent - Using Tokens)

| Component | Status | Notes |
|-----------|--------|-------|
| `Button.tsx` | ✅ Consistent | All variants use `var(--color-*)` tokens |
| `Input.tsx` | ✅ Consistent | Uses `input` utility (maps to tokens), error states use tokens |
| `Card.tsx` | ✅ Consistent | Variants use `var(--color-*)` tokens |
| `Badge.tsx` | ✅ Consistent | Status variants use `var(--color-status-*)` tokens |
| `Select.tsx` | ✅ Consistent | Uses `input` utility, tokens for states |
| `Modal.tsx` | ✅ Consistent | Uses `var(--color-*)` tokens, z-index token |
| `Toast.tsx` | ✅ Consistent | Type styles use `var(--color-status-*)` tokens |
| `Pagination.tsx` | ✅ Consistent | Uses `var(--color-*)` tokens |
| `Stepper.tsx` | ✅ Consistent | Status styles use `var(--color-*)` tokens |
| `DataTable.tsx` | ✅ Consistent | Uses `var(--color-*)` tokens, table utilities |
| `FormField.tsx` + field components | ✅ Consistent | Uses `label`, `input`, `input-error` utilities |
| `StatusBadge.tsx` | ✅ Consistent | Delegates to `Badge` component |
| `CommandPalette.tsx` | ✅ Consistent | Uses `var(--color-*)` tokens, z-index token |

### ⚠️ Layout Components (Need Token Migration)

#### `Sidebar.tsx` (27KB) - **HIGH PRIORITY**
**Hardcoded Values Found:**
| Line | Hardcoded Value | Should Use Token |
|------|-----------------|------------------|
| 40, 59 | `window.innerWidth < 1024`, `< 768` | `--breakpoint-lg`, `--breakpoint-md` (via Tailwind) |
| 61 | `w-[var(--sidebar-width-collapsed)]` | ✅ Already uses token |
| 61 | `w-[var(--sidebar-width-expanded)]` | ✅ Already uses token |
| 74-79 | Hardcoded category IDs: `workspace`, `manufacturing-operations`, `platform-admin` | Config constants (not tokens) |
| 139 | `'/'` keyboard shortcut | Feature constant |
| 240 | `text-[9.5px]` | `var(--text-caption-size)` or `text-caption` |
| 240 | `bg-blue-500/20 text-blue-200` | `var(--color-status-info-bg)` / `var(--color-status-info-text)` |
| 240 | `border-blue-400/30` | `var(--color-status-info-border)` |
| 250 | `bg-red-500/20 text-red-200` | `var(--color-status-danger-bg)` / `var(--color-status-danger-text)` |
| 250 | `border-red-400/30` | `var(--color-status-danger-border)` |
| 252 | `bg-emerald-500/20 text-emerald-200` | `var(--color-status-success-bg)` / `var(--color-status-success-text)` |
| 252 | `border-emerald-400/30` | `var(--color-status-success-border)` |
| 253 | `bg-sky-500/20 text-sky-200` | `var(--color-status-info-bg)` / `var(--color-status-info-text)` |
| 253 | `border-sky-400/30` | `var(--color-status-info-border)` |
| 282 | `bg-sidebar-bg-active` | ✅ Uses token |
| 282 | `text-sidebar-text-primary` | ✅ Uses token |
| 282 | `text-sidebar-text-secondary` | ✅ Uses token |
| 282 | `bg-sidebar-bg-hover` | ✅ Uses token |
| 287 | `bg-sidebar-brand-primary` | ✅ Uses token |
| 287 | `text-sidebar-text-primary` | ✅ Uses token |
| 287 | `text-sidebar-accent-light` | ✅ Uses token |
| 287 | `ring-sidebar-accent/50` | ✅ Uses token |
| 287 | `bg-sidebar-brand-primary/85` | ✅ Uses token |
| 287 | `bg-sidebar-bg-active` | ✅ Uses token |
| 287 | `bg-sidebar-bg-hover` | ✅ Uses token |
| 380 | `bg-sidebar-brand-primary` | ✅ Uses token |
| 380 | `text-sidebar-text-primary` | ✅ Uses token |
| 380 | `ring-sidebar-accent/50` | ✅ Uses token |
| 383 | `bg-sidebar-brand-hover` | ✅ Uses token |
| 383 | `text-sidebar-text-primary` | ✅ Uses token |
| 383 | `bg-sidebar-brand-primary` | ✅ Uses token |
| 385 | `bg-white/[0.08]` | `var(--sidebar-bg-active)` |
| 385 | `text-sidebar-text-primary` | ✅ Uses token |
| 385 | `text-sidebar-text-secondary` | ✅ Uses token |
| 385 | `bg-sidebar-bg-hover` | ✅ Uses token |
| 389 | `bg-amber-400` | `var(--color-brand-accent)` |
| 389 | `ring-sidebar-bg` | ✅ Uses token |
| 404 | `h-10` | `var(--sidebar-header-height)` or token |
| 405 | `bg-sidebar-brand-primary` | ✅ Uses token |
| 405 | `text-sidebar-text-primary` | ✅ Uses token |
| 405 | `ring-sidebar-accent/50` | ✅ Uses token |
| 407 | `bg-sidebar-brand-hover` | ✅ Uses token |
| 407 | `text-sidebar-text-primary` | ✅ Uses token |
| 407 | `bg-sidebar-brand-primary` | ✅ Uses token |
| 409 | `bg-white/[0.08]` | `var(--sidebar-bg-active)` |
| 409 | `text-sidebar-text-primary` | ✅ Uses token |
| 409 | `text-sidebar-text-secondary` | ✅ Uses token |
| 409 | `bg-sidebar-bg-hover` | ✅ Uses token |
| 416 | `text-white` | `var(--sidebar-text-primary)` |
| 419 | `text-sidebar-accent-light` | ✅ Uses token |
| 419 | `text-sidebar-text-secondary` | ✅ Uses token |
| 429 | `bg-white/20 text-white` | `var(--sidebar-text-primary)` with opacity |
| 431 | `bg-sky-500/20 text-sky-200` | `var(--color-status-info-bg)` / `var(--color-status-info-text)` |
| 431 | `border-sky-400/30` | `var(--color-status-info-border)` |
| 437 | `text-white/90` | `var(--sidebar-text-primary)` with opacity |
| 437 | `text-sidebar-text-secondary` | ✅ Uses token |
| 469 | `w-[var(--sidebar-width-collapsed)]` | ✅ Uses token |
| 469 | `w-[var(--sidebar-width-expanded)]` | ✅ Uses token |
| 476 | `h-[var(--sidebar-header-height)]` | ✅ Uses token |
| 486 | `fill="var(--sidebar-accent)"` | ✅ Uses token (inline SVG) |
| 487 | `fill="var(--sidebar-brand-primary)"` | ✅ Uses token (inline SVG) |
| 488 | `fill="var(--sidebar-accent-light)"` | ✅ Uses token (inline SVG) |
| 505 | `min-w-[44px] min-h-[44px]` | Touch target constants |
| 518 | `w-8 h-8` | Button size tokens |
| 539 | `w-3.5 h-3.5` | Icon size tokens |
| 549 | `h-8` | Input height token |
| 549 | `bg-white/[0.06]` | `var(--sidebar-bg-hover)` with opacity |
| 549 | `border-white/[0.08]` | `var(--sidebar-border)` |
| 549 | `focus:border-sidebar-accent/60` | ✅ Uses token |
| 562 | `text-[9.5px]` | `var(--text-caption-size)` |
| 562 | `border-white/[0.1]` | `var(--sidebar-border)` |
| 579 | `w-11 h-8` | Button size tokens |
| 579 | `bg-white/[0.06]` | `var(--sidebar-bg-hover)` |
| 579 | `hover:bg-white/[0.12]` | `var(--sidebar-bg-hover)` with opacity |
| 589 | `scrollbar-thumb-white/10` | Custom scrollbar |
| 589 | `scrollbar-track-transparent` | Custom scrollbar |
| 614 | `w-8 h-8` | Avatar size token |
| 614 | `bg-sidebar-brand-primary` | ✅ Uses token |
| 614 | `text-sidebar-text-primary` | ✅ Uses token |
| 628 | `p-1` | Spacing token |
| 628 | `hover:bg-sidebar-bg-hover` | ✅ Uses token |
| 641 | `w-2 h-2` | Indicator size token |
| 641 | `bg-emerald-400` | `var(--color-status-success-icon)` |
| 644 | `text-[9px]` | `var(--text-overline-size)` |
| 644 | `bg-white/[0.08]` | `var(--sidebar-border)` with opacity |
| 644 | `text-sidebar-accent-light` | ✅ Uses token |
| 650 | `p-2` | Spacing token |
| 663 | `w-4 h-4` | Icon size token |
| 676 | `min-w-[140px]` | Tooltip width token |
| 677 | `bg-sidebar-bg` | ✅ Uses token |
| 677 | `border-sidebar-border` | ✅ Uses token |
| 677 | `z-[var(--z-tooltip)]` | ✅ Uses token |
| 680 | `text-xs` | `var(--text-caption-size)` |
| 682 | `px-1.5 py-0.5` | Badge padding tokens |
| 682 | `text-[10px]` | `var(--text-caption-size)` |
| 682 | `bg-sidebar-brand-primary` | ✅ Uses token |
| 682 | `text-sidebar-text-primary` | ✅ Uses token |
| 688 | `text-[10px]` | `var(--text-caption-size)` |
| 688 | `text-sidebar-text-secondary` | ✅ Uses token |
| 703 | `bg-slate-950/60` | `var(--color-bg-modal-backdrop)` |

#### `Topbar.tsx` (17KB) - **HIGH PRIORITY**
**Hardcoded Values Found:**
| Line | Hardcoded Value | Should Use Token |
|------|-----------------|------------------|
| 184 | `h-[var(--topbar-height)]` | ✅ Uses token |
| 184 | `bg-[var(--color-bg-surface)]` | ✅ Uses token |
| 184 | `border-[var(--color-border-subtle)]` | ✅ Uses token |
| 184 | `z-[var(--z-sticky)]` | ✅ Uses token |
| 190 | `min-w-[44px] min-h-[44px]` | Touch target constants |
| 195 | `w-5 h-5` | Icon size token |
| 199 | `text-[var(--color-text-primary)]` | ✅ Uses token |
| 199 | `text-[var(--color-text-muted)]` | ✅ Uses token |
| 199 | `text-[var(--color-text-secondary)]` | ✅ Uses token |
| 216 | `w-[280px]` | Search width token |
| 216 | `h-9` | Input height token (should use `--input-height`) |
| 216 | `border-[var(--color-border-default)]` | ✅ Uses token |
| 216 | `rounded-md` | `var(--input-radius)` |
| 216 | `bg-[var(--color-bg-primary)]` | ✅ Uses token |
| 216 | `focus-within:border-[var(--color-border-focus)]` | ✅ Uses token |
| 217 | `w-4 h-4` | Icon size token |
| 220 | `ml-2` | Spacing token |
| 220 | `text-xs` | `var(--text-caption-size)` |
| 220 | `text-[var(--color-text-primary)]` | ✅ Uses token |
| 220 | `placeholder-[var(--color-text-muted)]` | ✅ Uses token |
| 250 | `w-[340px]` | Dropdown width token |
| 250 | `bg-[var(--color-bg-surface)]` | ✅ Uses token |
| 250 | `border-[var(--color-border-default)]` | ✅ Uses token |
| 250 | `rounded-lg` | `var(--radius-lg)` |
| 250 | `z-[var(--z-dropdown)]` | ✅ Uses token |
| 262 | `bg-[var(--color-bg-primary)]` | ✅ Uses token |
| 262 | `text-[var(--color-brand-primary-text)]` | ✅ Uses token |
| 262 | `text-[var(--color-text-primary)]` | ✅ Uses token |
| 262 | `hover:bg-[var(--color-bg-primary)]` | ✅ Uses token |
| 274 | `w-3.5 h-3.5` | Icon size token |
| 281 | `px-4 py-6` | Spacing tokens |
| 281 | `text-xs` | `var(--text-caption-size)` |
| 281 | `text-[var(--color-text-muted)]` | ✅ Uses token |
| 292 | `p-2` | Spacing token |
| 292 | `text-[var(--color-text-secondary)]` | ✅ Uses token |
| 292 | `hover:text-[var(--color-text-primary)]` | ✅ Uses token |
| 292 | `hover:bg-[var(--color-bg-primary)]` | ✅ Uses token |
| 297 | `w-5 h-5` | Icon size token |
| 299 | `min-w-4 h-4` | Badge size token |
| 299 | `bg-[var(--color-status-danger-text)]` | ✅ Uses token (but should be icon) |
| 299 | `text-white` | `var(--color-text-inverse)` |
| 299 | `text-[9px]` | `var(--text-overline-size)` |
| 300 | `leading-4` | Line height token |
| 300 | `font-bold` | Font weight token |
| 312 | `w-80 sm:w-96` | Dropdown width tokens |
| 312 | `bg-[var(--color-bg-surface)]` | ✅ Uses token |
| 312 | `border-[var(--color-border-default)]` | ✅ Uses token |
| 312 | `rounded-lg` | `var(--radius-lg)` |
| 312 | `z-[var(--z-dropdown)]` | ✅ Uses token |
| 314 | `px-4 py-3` | Spacing tokens |
| 314 | `border-[var(--color-border-subtle)]` | ✅ Uses token |
| 315 | `text-sm` | `var(--text-body-sm-size)` |
| 315 | `text-[var(--color-text-primary)]` | ✅ Uses token |
| 317 | `text-xs` | `var(--text-caption-size)` |
| 317 | `text-[var(--color-brand-primary-text)]` | ✅ Uses token |
| 322 | `max-h-80` | Max height token |
| 322 | `divide-[var(--color-border-subtle)]` | ✅ Uses token |
| 324 | `px-4 py-8` | Spacing tokens |
| 324 | `text-center` | Alignment utility |
| 324 | `text-xs` | `var(--text-caption-size)` |
| 324 | `text-[var(--color-text-muted)]` | ✅ Uses token |
| 331 | `px-4 py-3` | Spacing tokens |
| 331 | `opacity-75` | Opacity utility |
| 331 | `bg-[var(--color-bg-primary)]` | ✅ Uses token |
| 346 | `text-xs` | `var(--text-caption-size)` |
| 346 | `text-[var(--color-text-primary)]` | ✅ Uses token |
| 349 | `text-xs` | `var(--text-caption-size)` |
| 349 | `text-[var(--color-text-secondary)]` | ✅ Uses token |
| 352 | `text-[10px]` | `var(--text-caption-size)` |
| 352 | `text-[var(--color-text-muted)]` | ✅ Uses token |
| 358 | `p-1` | Spacing token |
| 358 | `text-[var(--color-text-muted)]` | ✅ Uses token |
| 358 | `hover:text-[var(--color-brand-primary-text)]` | ✅ Uses token |
| 363 | `w-3.5 h-3.5` | Icon size token |
| 375 | `w-8 h-8` | Avatar size token |
| 375 | `bg-[var(--color-brand-primary-light)]` | ✅ Uses token |
| 375 | `text-[var(--color-brand-primary-text)]` | ✅ Uses token |
| 375 | `text-xs` | `var(--text-caption-size)` |
| 379 | `text-xs` | `var(--text-caption-size)` |
| 379 | `text-[var(--color-text-primary)]` | ✅ Uses token |
| 383 | `text-[10px]` | `var(--text-caption-size)` |
| 383 | `text-[var(--color-text-muted)]` | ✅ Uses token |
| 387 | `w-8 h-8` | Button size token |
| 390 | `w-full h-full` | Full size utility |
| 390 | `text-[var(--color-text-secondary)]` | ✅ Uses token |
| 390 | `hover:text-[var(--color-text-primary)]` | ✅ Uses token |
| 390 | `hover:bg-[var(--color-bg-primary)]` | ✅ Uses token |
| 395 | `w-5 h-5` | Icon size token |

---

## Token Gaps Identified

### Missing Component Tokens (Need Addition to tokens.css)

| Token Category | Missing Tokens | Components Affected |
|----------------|----------------|---------------------|
| **Avatar** | `--avatar-size-sm`, `--avatar-size-md`, `--avatar-size-lg` | Sidebar, Topbar |
| **Icon** | `--icon-size-xs`, `--icon-size-sm`, `--icon-size-md`, `--icon-size-lg` | Sidebar, Topbar, all components |
| **Button** | `--btn-height-sm`, `--btn-height-md`, `--btn-height-lg` (exist but not used) | Topbar, Sidebar |
| **Input** | `--input-height-sm`, `--input-height`, `--input-height-lg` (exist but not used) | Topbar search |
| **Dropdown** | `--dropdown-width-sm`, `--dropdown-width-md`, `--dropdown-width-lg` | Topbar search, notifications |
| **Tooltip** | `--tooltip-max-width` (exists), `--tooltip-padding` | Sidebar tooltip |
| **Touch Target** | `--touch-target-min` (exists: 44px), `--touch-target-comfortable` (exists: 56px) | Sidebar, Topbar |
| **Scrollbar** | `--scrollbar-thumb`, `--scrollbar-track`, `--scrollbar-width` | Sidebar |
| **Badge** | `--badge-height-sm`, `--badge-height` (exist), `--badge-dot-size-sm`, `--badge-dot-size-md`, `--badge-dot-size-lg` | Badge component, Sidebar badges |
| **Search** | `--search-width`, `--search-height` | Topbar |

### Hardcoded Breakpoint Values
- Sidebar uses `1024` and `768` directly instead of Tailwind `lg:` and `md:` breakpoints
- Should use responsive utilities: `lg:flex`, `md:hidden`, etc.

---

## Action Plan

### Phase 1: Token Augmentation (tokens.css)
1. Add missing component tokens listed above
2. Ensure all existing component tokens are properly documented
3. Add semantic aliases for common patterns (e.g., `--sidebar-item-hover`)

### Phase 2: Shared UI Component Verification
1. Verify all shared UI components use component tokens (not raw spacing/color values)
2. Update `Button.tsx` to use `--btn-height-*` tokens via Tailwind config
3. Update `Input.tsx` to use `--input-height-*` tokens
4. Update `Badge.tsx` to use `--badge-*` tokens for sizing
5. Update `Pagination.tsx` to use component tokens

### Phase 3: Layout Component Migration (HIGH IMPACT)
1. **Sidebar.tsx**: Replace all hardcoded values with tokens
   - Breakpoints → Tailwind responsive utilities
   - Colors → semantic status/brand tokens
   - Sizing → component tokens
   - Touch targets → `--touch-target-*` tokens
2. **Topbar.tsx**: Replace all hardcoded values with tokens
   - Search width/height → component tokens
   - Dropdown widths → component tokens
   - Avatar/icon sizes → component tokens
   - Spacing → spacing tokens

### Phase 4: Cross-Component Consistency
1. Create shared constant file for navigation category IDs (not tokens, but config)
2. Ensure `AppShell.tsx` uses tokens for layout dimensions
3. Verify all module-specific components follow token patterns

---

## Token Mapping Reference (Quick Lookup)

### Colors (Most Used)
| Semantic Token | Light Value | Dark Value | Usage |
|----------------|-------------|------------|-------|
| `--color-brand-primary` | #0d4a8c | #1d68b8 | Primary actions, links |
| `--color-brand-accent` | #d97706 | #d97706 | Warnings, highlights |
| `--color-brand-secondary` | #0d9488 | #0d9488 | Success, quality |
| `--color-status-success-bg` | #d1faf1 | #0d3a2e | Completed states |
| `--color-status-success-text` | #0d7e73 | #5eead4 | Completed text |
| `--color-status-warning-bg` | #fef3c7 | #3d2e08 | In-progress states |
| `--color-status-warning-text` | #92400e | #fde047 | In-progress text |
| `--color-status-danger-bg` | #fef2f2 | #3d0d15 | Error states |
| `--color-status-danger-text` | #b91c1c | #fca5a5 | Error text |
| `--color-status-info-bg` | #e8f0fa | #0d2b4a | Info states |
| `--color-status-info-text` | #1356a8 | #7ec3ff | Info text |
| `--sidebar-bg` | #0b1d3a | #061324 | Sidebar background |
| `--sidebar-text-primary` | #f8fafc | #f8fafc | Sidebar primary text |
| `--sidebar-text-secondary` | #94b4d6 | #94b4d6 | Sidebar secondary text |
| `--sidebar-accent` | #38bdf8 | #38bdf8 | Sidebar accent |
| `--sidebar-brand-primary` | #1d68b8 | #1d68b8 | Sidebar brand |

### Sizing Tokens
| Token | Value | Usage |
|-------|-------|-------|
| `--sidebar-width-expanded` | 17rem | Expanded sidebar |
| `--sidebar-width-collapsed` | 4.75rem | Collapsed sidebar |
| `--sidebar-header-height` | 4.25rem | Sidebar header |
| `--topbar-height` | 4.25rem | Topbar height |
| `--input-height` | 2.625rem | Standard input |
| `--input-height-sm` | 2.25rem | Small input |
| `--input-height-lg` | 3rem | Large input |
| `--btn-height-sm` | 2rem | Small button |
| `--btn-height-md` | 2.625rem | Medium button |
| `--btn-height-lg` | 3rem | Large button |
| `--badge-height` | 1.5rem | Standard badge |
| `--badge-height-sm` | 1.25rem | Small badge |
| `--touch-target-min` | 44px | Minimum touch |
| `--touch-target-comfortable` | 56px | Comfortable touch |

---

## Verification Checklist

After migration, verify:
- [ ] No hardcoded color values (hex, rgb, named colors) in components
- [ ] No hardcoded spacing values (px, rem) - use spacing tokens
- [ ] No hardcoded breakpoint values - use Tailwind responsive
- [ ] No hardcoded sizing values - use component tokens
- [ ] Dark theme works correctly for all components
- [ ] High contrast mode works correctly
- [ ] Reduced motion respected
- [ ] Print styles work for job cards/reports
- [ ] Shop-floor mode (coarse pointer) enlarges touch targets

---

## Notes

1. **Inline SVG in Sidebar** (lines 486-488) correctly uses CSS variables via `fill="var(--sidebar-accent)"` - this is the correct pattern.

2. **Tailwind Config** already maps most semantic tokens. Need to add component token mappings for heights/widths.

3. **Sidebar/Topbar** are the largest components with most hardcoded values - prioritize these for migration.

4. **Shared UI components** are already ~95% compliant - only need minor updates to use component sizing tokens.

5. **Navigation category IDs** in Sidebar (workspace, manufacturing-operations, platform-admin) are config constants, not design tokens. Should be moved to a shared constants file.

---

**Next Steps:** Begin Phase 1 token augmentation in `tokens.css`, then proceed with Phase 2-3 migration.