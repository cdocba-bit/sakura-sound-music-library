-- Optional: enables online album suggestions. Run once in SQL Editor.
create table if not exists public.metadata_lookup_clock (
  id integer primary key check (id = 1),
  last_request timestamptz not null
);
alter table public.metadata_lookup_clock enable row level security;
revoke all on public.metadata_lookup_clock from anon, authenticated;

create or replace function public.reserve_metadata_lookup()
returns boolean language plpgsql security definer set search_path = '' as $$
declare permitted boolean;
begin
  if auth.uid() is null or not public.is_library_admin() then return false; end if;
  perform pg_advisory_xact_lock(74421851);
  insert into public.metadata_lookup_clock as c(id, last_request)
  values (1, clock_timestamp())
  on conflict (id) do update set last_request = excluded.last_request
    where c.last_request <= clock_timestamp() - interval '1100 milliseconds'
  returning true into permitted;
  return coalesce(permitted, false);
end;
$$;
revoke all on function public.reserve_metadata_lookup() from public;
grant execute on function public.reserve_metadata_lookup() to authenticated;
