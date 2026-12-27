# Kansai '27 — Design System & Component Contracts (`DESIGN.md`)

Aesthetic: **Japanese Editorial + Precision Transit Utility** (inspired by MUJI, Linear, and Osaka Keihan railway signage).
Mode: **Operate + Read** — warm washi-paper daylight utility with an elevated sumi-ink dark mode.

---

## 1. Color System (OKLCH + Alpha Borders)

Always reference CSS custom properties defined in `src/index.css` — never invent raw purples, neons, or opaque gray borders.

| Token | Light Mode (Washi Paper) | Dark Mode (Sumi Night) | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `oklch(0.985 0.004 85)` | `#12141a` | Page ground |
| `--bg-surface` | `oklch(1 0 0)` | `#191c24` | Primary cards, panels |
| `--bg-subtle` | `oklch(0.960 0.006 85)` | `#1f232d` | Recessed wells, secondary pills, inputs |
| `--bg-elevated` | `oklch(1 0 0)` | `#222631` | Modals, drawers, sticky rails |
| `--border-subtle` | `rgb(0 0 0 / 0.07)` | `rgb(255 255 255 / 0.08)` | Hairline dividers |
| `--border-default` | `rgb(0 0 0 / 0.10)` | `rgb(255 255 255 / 0.11)` | Card & control borders |
| `--border-strong` | `rgb(0 0 0 / 0.18)` | `rgb(255 255 255 / 0.19)` | Hover / active focus borders |
| `--text-primary` | `oklch(0.19 0.015 260)` | `oklch(0.95 0.005 85)` | Headings, primary copy (≥7:1) |
| `--text-secondary` | `oklch(0.40 0.015 260)` | `oklch(0.78 0.008 260)` | Body & descriptions (≥6:1) |
| `--text-muted` | `oklch(0.49 0.012 260)` | `oklch(0.70 0.010 260)` | Timestamps, metadata (≥4.6:1) |
| `--accent-emerald` | `oklch(0.45 0.13 155)` | `oklch(0.72 0.14 155)` | Keihan transit, active nav, completed states |
| `--accent-emerald-soft` | `oklch(0.50 0.13 155 / 0.10)` | `oklch(0.72 0.14 155 / 0.14)` | Emerald pill / active row tint |
| `--btn-emerald-bg` | `oklch(0.42 0.13 155)` | `oklch(0.42 0.13 155)` | Solid emerald button fill (white text ≥5.3:1) |
| `--accent-vermilion` | `oklch(0.52 0.20 27)` | `oklch(0.75 0.16 27)` | Urgent deadlines, Torii accents, primary CTAs |
| `--accent-vermilion-soft` | `oklch(0.57 0.20 27 / 0.10)` | `oklch(0.75 0.16 27 / 0.14)` | Urgent warning tint |
| `--btn-vermilion-bg` | `oklch(0.50 0.20 27)` | `oklch(0.51 0.19 27)` | Solid vermilion CTA fill (white text ≥4.8:1) |
| `--accent-jr-blue` | `oklch(0.46 0.14 245)` | `oklch(0.67 0.14 245)` | JR West Kansai line signage only |
| `--accent-amber` | `oklch(0.56 0.14 75)` | `oklch(0.75 0.14 75)` | Caution / transfer alerts |

---

## 2. Typography & Numeric Discipline

- **UI / Headings:** `Plus Jakarta Sans` (`font-sans`). Headings use `text-wrap: balance` and tight tracking (`-0.025em` to `-0.015em`). Body copy uses `text-wrap: pretty`.
- **Japanese Kanji / Kana:** `Noto Sans JP` (`.font-jp` utility class).
- **Data / Codes ONLY:** `JetBrains Mono` (`.font-mono-data`) strictly for train line codes (`KH05`), Yen/PHP amounts, timestamps, `WINTER2027`, addresses, phone numbers, and luggage weights. Never use monospace for marketing headings or prose.
- **Tabular Numbers:** Always apply `.tabular-nums` on countdowns, prices, percentages, counts, weights, and timetables.

---

## 3. Surface, Radius, Spacing & Motion Rules

- **Concentric Corner Radii:** Outer cards use `16px` (`rounded-2xl`). Nested surfaces inside `p-2` (`8px`) use `8px` (`rounded-lg`); inside `p-1.5` (`6px`) use `10px` (`rounded-[10px]`). Formula: `R_inner = max(0px, R_outer - padding)`.
- **Declare Elevation Once:** Standard cards use crisp `1px solid var(--border-default)` (`.surface-card`) without wide ghost drop shadows. Modals/drawers use `.surface-modal` with subtle offset shadow.
- **Touch Targets:** Every interactive button, checkbox row, tab, and close trigger MUST have a minimum `44px × 44px` hit target (`min-h-[44px] min-w-[44px]`).
- **Motion Craft:** Fast, purposeful transitions (`150ms–240ms`, cubic-bezier `[0.22, 1, 0.36, 1]`). Always respect `prefers-reduced-motion` (`useReducedMotion()` in Framer Motion).
- **Strict Anti-Slop Bans:**
  - ZERO filler pills ("NEW", "AI-Powered", "PRO").
  - ZERO redundant eyebrow tags repeating the headline.
  - ZERO sparkle emojis (`✨`) or unicode emoji standing in for UI icons — use `lucide-react` exclusively (`strokeWidth={1.9}` to `2.2`).
  - ZERO rainbow/violet/neon gradients or heavy colored left-border callouts (`>1px`).

---

## 4. Exported Component Contracts (for Parallel Peer Development)

All views are imported by `src/App.tsx`. Do NOT change these exported names or required signatures:

```ts
export type AppTab = 'overview' | 'itinerary' | 'transit' | 'budget' | 'packing' | 'toolkit';
export type ToolkitSubTab = 'toolkit' | 'cohort';
```

### Owned by `@ui-itinerary`
- `src/components/ItineraryView.tsx`
  `export function ItineraryView({ onNavigateTab }: { onNavigateTab?: (tab: AppTab, subTab?: ToolkitSubTab) => void }): JSX.Element`
- `src/components/TransitView.tsx`
  `export function TransitView(): JSX.Element`
- `src/components/CohortHubView.tsx`
  `export function CohortHubView(): JSX.Element`

### Owned by `@ui-tools`
- `src/components/BudgetView.tsx`
  `export function BudgetView(): JSX.Element`
- `src/components/PackingView.tsx`
  `export function PackingView(): JSX.Element`
- `src/components/ToolkitView.tsx`
  `export function ToolkitView(): JSX.Element`

### Owned by `@architect`
- `src/components/Layout.tsx`
- `src/components/AuthModal.tsx`
- `src/components/OverviewDashboard.tsx`

---

## 5. Store Hook Contract (`src/lib/store.ts`)

Import `{ useTripStore }` from `../lib/store` in any view. It works immediately without login (localStorage + live Supabase public Realtime for poll votes & cohort board) and seamlessly syncs personal checklist, packing, expenses, day notes, and flight details to Supabase when signed in.

Key properties exposed by `useTripStore()`:
- Auth & sync: `user`, `profile`, `syncStatus` (`'local' | 'syncing' | 'synced' | 'error'`), `isCloudEnabled`, `openAuthModal()`, `signOut()`, `updateProfile(patch)`
- Checklist: `checklist`, `toggleChecklistItem(itemKey)`, `updateChecklistNote(itemKey, note)`
- Packing: `packingItems`, `togglePackingItem(id)`, `addPackingItem(input)`, `deletePackingItem(id)`, `togglePackingEssential(id)`, `resetPackingItems()`
- Expenses: `expenses`, `fxRate`, `setFxRate(rate)`, `includeUsj`, `setIncludeUsj(v)`, `addExpense(input)`, `deleteExpense(id)`
- Day notes: `dayNotes`, `addDayNote(input)`, `deleteDayNote(id)`
- Jan 24 Poll: `pollVotes`, `myVoteOption`, `castPollVote(optionKey, voterName?)`, `pollLoading`
- Cohort Hub: `cohortMessages`, `postCohortMessage(input)`, `deleteCohortMessage(id)`, `cohortLoading`, `voterId`
- UI State: `theme` (`'light' | 'dark'`), `toggleTheme()`
