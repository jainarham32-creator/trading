-- Migration 009 — price_history: split/dividend-adjusted daily closes + volumes for the Nifty 750
-- (Nifty Total Market) universe, powering the Technical Scans tab.
--
-- One row per user holding a jsonb blob (same convention as ema_state — NOT one row per stock):
--   { "lastDate": "2026-12-31",
--     "dates":    ["2026-01-02", ... up to 252 trading dates, oldest first],
--     "s": { "RELIANCE": { "c": [up to 252 closes, aligned to the END of `dates`],
--                          "v": [up to 50 daily volumes, aligned to the end] }, ... } }
-- Kept separate from ema_state on purpose: ema_state is scoped to the NIFTY 500 and its EMAs feed the
-- breadth series; widening it to 750 names would silently change every historical breadth number.
--
-- Additive only. Run by hand in the Supabase SQL Editor.

create table if not exists public.price_history (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  state      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.price_history enable row level security;

create policy "price_history_select_own" on public.price_history
  for select using (auth.uid() = user_id);
create policy "price_history_insert_own" on public.price_history
  for insert with check (auth.uid() = user_id);
create policy "price_history_update_own" on public.price_history
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "price_history_delete_own" on public.price_history
  for delete using (auth.uid() = user_id);
