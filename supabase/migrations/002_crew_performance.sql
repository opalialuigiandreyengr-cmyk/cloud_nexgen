-- Add crew_performance jsonb column to daily_summaries
alter table public.daily_summaries
  add column if not exists crew_performance jsonb not null default '[]'::jsonb;
