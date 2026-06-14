-- Feeds AI fields migration (run in Supabase SQL editor).
-- This project stores "适合性格" in feeds.character_style (JSON string array).
-- Seasons are stored as a Postgres text[] with a strict enum-like CHECK.

alter table public.feeds
  add column if not exists prompt_top text,
  add column if not exists prompt_top1 text,
  add column if not exists prompt_top2 text,
  add column if not exists prompt_bottom text,
  add column if not exists prompt_shoes text,
  add column if not exists prompt_accessories text,
  add column if not exists prompt_scene text,
  add column if not exists suitable_seasons text[],
  add column if not exists ai_analyzed_at timestamptz,
  add column if not exists ai_provider text,
  add column if not exists ai_model text,
  add column if not exists ai_prompt_version int;

-- Restrict suitable_seasons elements to 春/夏/秋/冬.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'feeds_suitable_seasons_allowed'
  ) then
    alter table public.feeds
      add constraint feeds_suitable_seasons_allowed
      check (
        suitable_seasons is null
        or suitable_seasons <@ array['春','夏','秋','冬']::text[]
      );
  end if;
end $$;
