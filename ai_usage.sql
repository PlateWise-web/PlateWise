-- Run once in Supabase SQL Editor. Counts only, no content stored.
create table if not exists public.ai_usage_kind (
  user_id uuid not null,
  day     date not null,
  kind    text not null,
  n       int  not null default 0,
  primary key (user_id, day, kind)
);
alter table public.ai_usage_kind enable row level security; -- no policies: only the service role touches it

create or replace function public.ai_bump(p_user uuid, p_day date, p_kind text, p_delta int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare v int;
begin
  if p_delta = 0 then
    select n into v from ai_usage_kind where user_id = p_user and day = p_day and kind = p_kind;
    return coalesce(v, 0);
  end if;
  insert into ai_usage_kind (user_id, day, kind, n)
  values (p_user, p_day, p_kind, greatest(p_delta, 0))
  on conflict (user_id, day, kind)
  do update set n = greatest(0, ai_usage_kind.n + p_delta)
  returning n into v;
  return v;
end $$;

revoke all on function public.ai_bump(uuid, date, text, int) from public, anon, authenticated;
grant execute on function public.ai_bump(uuid, date, text, int) to service_role;

-- optional: clean old rows
-- delete from public.ai_usage_kind where day < current_date - 7;
