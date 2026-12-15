-- Run once in the existing Supabase SQL Editor. Safe to rerun.
create table if not exists public.listener_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_seen timestamptz not null default now()
);
alter table public.listener_presence enable row level security;
revoke all on public.listener_presence from anon, authenticated;

-- The server clock sets the timestamp. Only the caller's presence is updated.
create or replace function public.touch_listener_presence()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  insert into public.listener_presence(user_id, last_seen) values (auth.uid(), now())
  on conflict (user_id) do update set last_seen = excluded.last_seen;
end;
$$;
revoke all on function public.touch_listener_presence() from public;
grant execute on function public.touch_listener_presence() to authenticated;

create or replace function public.library_analytics()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.is_library_admin() then raise exception 'Admin access required'; end if;
  select jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'online', (select count(*) from public.listener_presence where last_seen > now() - interval '2 minutes'),
    'active_7d', (select count(distinct user_id) from public.listening_events where played_at >= now() - interval '7 days'),
    'plays', (select count(*) from public.listening_events),
    'plays_7d', (select count(*) from public.listening_events where played_at >= now() - interval '7 days'),
    'albums', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select s.album_title as name, count(*) as plays from public.listening_events e
      join public.songs s on s.id = e.song_id where s.visibility = 'public'
      group by s.album_title order by count(*) desc, s.album_title limit 5
    ) x), '[]'::jsonb),
    'listeners', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select p.display_name as name, count(*) as plays from public.listening_events e
      join public.profiles p on p.id = e.user_id
      group by p.id, p.display_name order by count(*) desc, p.display_name limit 5
    ) x), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(to_jsonb(x) order by x.day) from (
      select to_char(e.played_at at time zone 'UTC', 'YYYY-MM-DD') as day, count(*) as plays
      from public.listening_events e where e.played_at >= now() - interval '7 days'
      group by 1
    ) x), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function public.library_analytics() from public;
grant execute on function public.library_analytics() to authenticated;

-- Limit optional AI requests per signed-in account, using the database clock.
create table if not exists public.recommendation_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  requests integer not null
);
alter table public.recommendation_usage enable row level security;
revoke all on public.recommendation_usage from anon, authenticated;
create or replace function public.reserve_recommendation_request()
returns boolean language plpgsql security definer set search_path = '' as $$
declare used integer;
begin
  if auth.uid() is null then return false; end if;
  insert into public.recommendation_usage as u(user_id, window_start, requests)
  values (auth.uid(), now(), 1)
  on conflict (user_id) do update set
    window_start = case when u.window_start < now() - interval '1 hour' then now() else u.window_start end,
    requests = case when u.window_start < now() - interval '1 hour' then 1 else u.requests + 1 end
  returning requests into used;
  return used <= 20;
end;
$$;
revoke all on function public.reserve_recommendation_request() from public;
grant execute on function public.reserve_recommendation_request() to authenticated;
