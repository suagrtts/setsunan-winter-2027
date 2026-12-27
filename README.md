# Setsunan Winter 2027 — Interactive Trip Hub

An interactive, mobile-first trip companion and cohort planner for the **Setsunan University Winter Program 2027** (January 17–29, 2027 · Osaka & Kansai, Japan), built for the **CIT-U student cohort**.

Works immediately offline via `localStorage` with optional **Supabase** cloud sync and real-time cohort collaboration.

## Features

- **Overview Command Center** — Live Osaka (JST) & Cebu (PHT) clocks, Jan 17 departure countdown, dynamic next-deadline spotlight, filterable pre-departure checklist, interactive Flywire `¥85,000` (`WINTER2027`) payment guide, and flight check-in/departure ETA calculator.
- **13-Day Itinerary (Jan 17–29)** — Official Setsunan University timetable, Kansai field-trip details, weather alerts, personal day notes (`w27_day_notes`), and a live real-time **Sunday Jan 24 Free Day Cohort Poll** (`w27_cohort_votes`).
- **Kansai Transit Navigator** — Step-by-step railway timelines for KIX → Dormitory (Noe Station) and daily Noe → Setsunan campus commutes (Neyagawashi West Exit Bus Stop #3), interactive Target Arrival Time calculator, curated Kansai routes, and a full-screen high-contrast **Show-to-Staff / Taxi Kanji Card**.
- **Budget & Expense Tracker** — Bidirectional `JPY ⇄ PHP` converter with editable FX rate and 10% Tax-Free savings preview, stacked category baseline with USJ toggle, and personal expense logging (`w27_expenses`).
- **Winter Packing & Luggage Estimator** — Curated Osaka/Awaji winter checklist with live `20.0 kg` Check-In and `7.0 kg` Carry-On weight limit gauges (`w27_packing_items`), aviation battery rules, and custom item support.
- **Japanese Survival Toolkit & CIT-U Cohort Hub** — Categorized Japanese & Osaka-ben phrasebook with speech synthesis (`ja-JP` normal & `0.7×` slow), flashcard study deck, official & emergency contacts, and a real-time 12-student cohort message board (`w27_cohort_messages`).

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Framer Motion, Lucide React
- **Backend & Realtime:** Supabase (Auth, PostgreSQL with Row-Level Security, Realtime Broadcast/Postgres Changes)
- **Hosting:** Render Static Site (`render.yaml` Blueprint)

## Local Development

### Prerequisites

- Node.js 20+ and npm

### Setup

1. Install dependencies:

   ```bash
   npm ci
   ```

2. Create your local environment file from the template:

   ```bash
   cp .env.example .env.local
   ```

3. Fill in `.env.local` with your Supabase project URL and **publishable/anon key only** (never use a `service_role` key in frontend code):

   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-publishable-or-anon-key
   ```

   > The app also runs cleanly without Supabase credentials using `localStorage` fallback mode.

4. Start the local dev server:

   ```bash
   npm run dev
   ```

5. Typecheck and build for production:

   ```bash
   npm run typecheck
   npm run build
   ```

## Supabase Schema & Security

The database schema and Row-Level Security (RLS) policies live in [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql).

Apply this migration to your Supabase PostgreSQL instance via the Supabase SQL Editor or CLI to create the 7 namespaced tables:

| Table | Access Scope | Realtime |
| --- | --- | --- |
| `w27_profiles` | Per-user (`authenticated`, `id = auth.uid()`) | No |
| `w27_checklist_items` | Per-user (`authenticated`, `user_id = auth.uid()`) | No |
| `w27_packing_items` | Per-user (`authenticated`, `user_id = auth.uid()`) | No |
| `w27_expenses` | Per-user (`authenticated`, `user_id = auth.uid()`) | No |
| `w27_day_notes` | Per-user (`authenticated`, `user_id = auth.uid()`) | No |
| `w27_cohort_votes` | Public read; scoped write for `auth.uid()` or `guest_*` IDs | Yes |
| `w27_cohort_messages` | Public read; `authenticated` write scoped to `author_id = auth.uid()` | Yes |

## Deploying to Render

This repository includes a [`render.yaml`](render.yaml) Render Blueprint pre-configured as a Static Site:

- **Runtime:** `static`
- **Build Command:** `npm ci && npm run build`
- **Publish Directory:** `./dist`
- **SPA Rewrite Rule:** `/*` → `/index.html`
- **Environment Variables:**
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`

Connect the repository in Render (Blueprint or Static Site), set the two `VITE_SUPABASE_*` environment variables, and deploy from `main`.
