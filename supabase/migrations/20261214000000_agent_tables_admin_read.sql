-- The studio agent's tables had row level security on and no policy, so the admin's own (signed-in) pages read
-- nothing: /admin/creators/desk said "No suggestions yet" and US$0.00 spent while the server had written them
-- (found 8 Dec 2026). The admin may read; only the server (service role) writes, as before.
drop policy if exists "agent runs: admin reads" on public.agent_runs;
create policy "agent runs: admin reads" on public.agent_runs
  for select to authenticated using ((select private.is_admin()));

drop policy if exists "agent suggestions: admin reads" on public.agent_suggestions;
create policy "agent suggestions: admin reads" on public.agent_suggestions
  for select to authenticated using ((select private.is_admin()));
