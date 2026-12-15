-- Run once in the existing Supabase SQL Editor. Safe to rerun.
alter table public.songs add column if not exists mood_tags text[] not null default '{}';
alter table public.songs add column if not exists mood_source text not null default 'unreviewed';

create or replace function public.library_analytics_with_artists()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.is_library_admin() then raise exception 'Admin access required'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.plays desc, x.name), '[]'::jsonb)
  into result from (
    select s.artist_name as name, count(*) as plays
    from public.listening_events e join public.songs s on s.id = e.song_id
    where s.visibility = 'public'
    group by s.artist_name order by count(*) desc, s.artist_name limit 5
  ) x;
  return public.library_analytics() || jsonb_build_object('artists', result);
end;
$$;
revoke all on function public.library_analytics_with_artists() from public;
grant execute on function public.library_analytics_with_artists() to authenticated;
