# Kansai '27 — Calm Architectural Design System (`DESIGN.md`)

Aesthetic: **Calm Architectural Minimalism** (Apple × Linear × MUJI).
Philosophy: **95% Monochrome Neutral Surfaces, Quiet Typography, Progressive Disclosure, Zero Neon Boxes.**

---

## 1. Color System (95% Monochrome Neutral + ONE Restrained Accent)

Every token below guarantees WCAG AA contrast (`>= 4.8:1` for muted text, `>= 13:1` for primary ink) in both Light and Dark themes.

| Token | Light Mode (Alabaster) | Dark Mode (Deep Charcoal) | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#fafaf8` | `#0e0f11` | Page ground |
| `--bg-surface` | `#ffffff` | `#151619` | Primary cards & panels |
| `--bg-subtle` | `#f3f3ef` | `#1d1f23` | Recessed wells, inputs, borderless chips |
| `--bg-active` | `#ebebe5` | `#25282e` | Selected tab / active list row |
| `--bg-elevated` | `#ffffff` | `#191b1f` | Modals & slide-over drawers |
| `--border-subtle` | `rgb(0 0 0 / 0.06)` | `rgb(255 255 255 / 0.06)` | Hairline row dividers |
| `--border-default` | `rgb(0 0 0 / 0.09)` | `rgb(255 255 255 / 0.09)` | Card & input frames |
| `--border-strong` | `rgb(0 0 0 / 0.16)` | `rgb(255 255 255 / 0.16)` | Hover & focus borders |
| `--text-primary` | `#141413` | `#f2f2f0` | Headings, active labels, primary copy |
| `--text-secondary` | `#575752` | `#a4a6ac` | Body descriptions, secondary labels |
| `--text-muted` | `#6a6a64` | `#8f9198` | Metadata, timestamps, quiet dividers |
| `--ink-solid-bg` | `#141413` | `#f2f2f0` | Primary CTA button fill (`.btn-primary`) |
| `--ink-solid-fg` | `#ffffff` | `#111214` | Primary CTA button text |
| `--accent-urgent` | `#b23f24` | `#ea8b73` | Terracotta **text or 2px dot/bar ONLY** when genuinely urgent |
| `--accent-done` | `#266146` | `#7ec09e` | Quiet muted sage **check icons ONLY** |

---

## 2. Strictly Banned Patterns (Zero-Neon Rule)

1. **ZERO colored-border tinted boxes or pills:** Never create translucent green, red, amber, or blue boxes with matching colored borders (`bg-green-*/10 border-green-*`, `bg-red-*/15 border-red-*`, etc.).
2. **Active states are calm neutral:** Selected day cards, active tabs, and active nav items use `bg-[var(--bg-active)]` or `bg-[var(--bg-subtle)]` + crisp `text-[var(--text-primary)]` (optionally a thin `2px` neutral or `--text-primary` indicator) — NEVER glowing green outlines or saturated colored boxes.
3. **Metadata is quiet typography:** Statuses (`Arrival Day`, categories, dates, fares) render as plain muted text separated by `·` (`text-xs text-[var(--text-muted)]`) or borderless `.chip-neutral` (`bg-[var(--bg-subtle)] text-[var(--text-secondary)]`).
4. **Alerts & Reminders are calm neutral lists:** Never stack 2–4 colored alert boxes. Consolidate warnings/reminders into a single calm `.surface-card` or collapsible section with hairline dividers and muted/terracotta icons (`text-[var(--accent-urgent)]` on the icon or lead label ONLY, never tinted backgrounds).
5. **Progressive Disclosure / Anti-Overwhelm:** Show the highest-priority content cleanly upfront with generous spacing (`p-6`, `gap-6`). Collapse secondary reference tables, extra routes, long forms, or full 27-card walls behind clean expandable toggles (`Show all ...` / `+ Add ...`).

---

## 3. Typography (`Geist` + `Noto Sans JP` + `Geist Mono`)

- **UI & Headings:** `Geist` (`font-sans`). Headings use tight architectural tracking (`-0.024em`) and `text-wrap: balance`.
- **Japanese Kanji & Kana:** `Noto Sans JP` (`.font-jp`).
- **Monospace ONLY for Numeric Readouts & Codes:** `Geist Mono` (`.font-mono-data` + `.tabular-nums`) strictly for countdown digits, Yen/PHP amounts, clock times, luggage weights, invoice code `WINTER2027`, and station/phone codes. **Never** use monospace for English labels, section titles, subtitles, or day descriptions.

---

## 4. Layout, Spacing, Touch & Motion Rules

- **Concentric Radii:** Outer cards `14px` (`.surface-card`), recessed insets `10px` (`.surface-subtle`), inner controls `8px` (`rounded-[8px]`).
- **Touch Targets:** Every interactive button, checkbox hit area, input, tab, and close trigger MUST have `min-h-[44px]` (and `min-w-[44px]` for icon buttons). Never nest interactive controls (`<button>` inside `<div role="button">`).
- **Motion:** Subtle, snappy `< 220ms` opacity/elevation transitions honoring `prefers-reduced-motion`.

---

## 5. Exported Component Contracts

- `src/components/ItineraryView.tsx`: `export function ItineraryView({ onNavigateTab }: { onNavigateTab?: (tab: AppTab, subTab?: ToolkitSubTab) => void })`
- `src/components/TransitView.tsx`: `export function TransitView()`
- `src/components/CohortHubView.tsx`: `export function CohortHubView()`
- `src/components/BudgetView.tsx`: `export function BudgetView()`
- `src/components/PackingView.tsx`: `export function PackingView()`
- `src/components/ToolkitView.tsx`: `export function ToolkitView()`
