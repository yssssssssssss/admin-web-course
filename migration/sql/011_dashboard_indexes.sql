-- Candidates measured by scripts/perf/dashboard-indexes.mjs. Check for
-- equivalent existing indexes and available write headroom before rollout.
-- On a busy installation build each separately with CONCURRENTLY outside a transaction.
create index if not exists p09_cases on public.cases (
  target_user_id,(case when is_pinned then 0 when status='draft' then 1 else 2 end),
  (coalesce(pinned_at,created_at)) desc nulls last,created_at desc nulls last,id
);
create index if not exists p09_grants on public.course_authorizations (
  course_id,user_id,created_at desc nulls last,id desc
);
create index if not exists p09_versions on public.home_config_versions (
  user_id,config_id,created_at desc nulls last,id desc
);
