-- Run this whole file in Supabase → SQL Editor for a new project.
-- New accounts are always regular users. Promote the first owner manually below.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Music fan',
  email text,
  email_confirmed_at timestamptz,
  role text not null default 'user' check (role in ('user', 'admin')),
  is_owner boolean not null default false,
  created_at timestamptz not null default now()
);

-- Also works when this script is applied to a project created from an older draft.
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists email_confirmed_at timestamptz;
alter table public.profiles add column if not exists is_owner boolean not null default false;

-- The earliest existing admin becomes the Library Owner if no owner is set.
update public.profiles
set is_owner = true
where id = (
  select id from public.profiles where role = 'admin' order by created_at asc limit 1
)
and not exists (select 1 from public.profiles where is_owner);

alter table public.profiles enable row level security;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, email, email_confirmed_at)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', 'Music fan'), new.email, new.email_confirmed_at)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_music_library on auth.users;
create trigger on_auth_user_created_music_library
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

-- Security-definer helper lets policies check admin status without exposing auth.users.
create or replace function public.is_library_admin()
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

create or replace function public.is_library_owner()
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and is_owner
  );
$$;

create or replace function public.set_catalog_admin(target_user_id uuid, make_admin boolean)
returns void
language plpgsql
security definer set search_path = ''
as $$
begin
  if not public.is_library_owner() then
    raise exception 'Only the Library Owner can manage administrator access';
  end if;
  if target_user_id = (select auth.uid()) then
    raise exception 'The Library Owner account cannot be changed here';
  end if;
  if exists (select 1 from public.profiles where id = target_user_id and is_owner) then
    raise exception 'The Library Owner account cannot be changed here';
  end if;
  update public.profiles
  set role = case when make_admin then 'admin' else 'user' end
  where id = target_user_id;
  if not found then raise exception 'Account was not found'; end if;
end;
$$;
revoke all on function public.set_catalog_admin(uuid, boolean) from public;
grant execute on function public.set_catalog_admin(uuid, boolean) to authenticated;

-- Let only the Library Owner permanently delete a non-owner account.
-- Require the account's uploaded songs to be removed first so storage files
-- cannot be orphaned when the user's auth record is deleted.
create or replace function public.delete_library_account(target_user_id uuid)
returns void
language plpgsql
security definer set search_path = ''
as $$
begin
  if not public.is_library_owner() then
    raise exception 'Only the Library Owner can delete accounts';
  end if;
  if target_user_id = (select auth.uid()) then
    raise exception 'The Library Owner account cannot be deleted here';
  end if;
  if exists (select 1 from public.profiles where id = target_user_id and is_owner) then
    raise exception 'The Library Owner account cannot be deleted here';
  end if;
  if exists (select 1 from public.songs where owner_id = target_user_id) then
    raise exception 'Delete this account’s uploaded songs before deleting the account';
  end if;
  delete from auth.users where id = target_user_id;
  if not found then raise exception 'Account was not found'; end if;
end;
$$;
revoke all on function public.delete_library_account(uuid) from public;
grant execute on function public.delete_library_account(uuid) to authenticated;

create or replace function public.sync_profile_auth_fields()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  update public.profiles
  set email = new.email, email_confirmed_at = new.email_confirmed_at
  where id = new.id;
  return new;
end;
$$;

drop trigger if exists sync_profile_auth_fields on auth.users;
create trigger sync_profile_auth_fields
  after update of email, email_confirmed_at on auth.users
  for each row execute procedure public.sync_profile_auth_fields();

drop policy if exists "Users can read their own profile" on public.profiles;
drop policy if exists "Users can read own profile and admins can list users" on public.profiles;
create policy "Users can read own profile and admins can list users" on public.profiles
  for select to authenticated using (auth.uid() = id or public.is_library_admin());

drop policy if exists "Users can update their own display name" on public.profiles;
create policy "Users can update their own display name" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

revoke update on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

create table if not exists public.songs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  title text not null,
  artist_name text not null,
  album_title text not null default 'Single',
  file_path text not null,
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  created_at timestamptz not null default now()
);

alter table public.songs enable row level security;
grant select, insert, update, delete on table public.songs to authenticated;
grant select on table public.songs to anon;

-- Authenticated clients can update display_name only; the column grant above
-- prevents users from changing role through the browser. Database owners can
-- promote the first Library Owner from the SQL Editor.

drop policy if exists "Users can see public or their own songs" on public.songs;
create policy "Users can see public or their own songs" on public.songs
  for select to authenticated
  using (visibility = 'public' or owner_id = (select auth.uid()) or public.is_library_admin());

drop policy if exists "Guests can browse public songs" on public.songs;
create policy "Guests can browse public songs" on public.songs
  for select to anon
  using (visibility = 'public');

drop policy if exists "Users can add their own private songs" on public.songs;
create policy "Users can add their own private songs" on public.songs
  for insert to authenticated
  with check (
    (owner_id = (select auth.uid()) and visibility = 'private')
    or (public.is_library_admin() and owner_id is null and visibility = 'public')
  );

drop policy if exists "Owners and admins can update songs" on public.songs;
create policy "Owners and admins can update songs" on public.songs
  for update to authenticated
  using (owner_id = (select auth.uid()) or public.is_library_admin())
  with check (owner_id = (select auth.uid()) or public.is_library_admin());

drop policy if exists "Owners and admins can delete songs" on public.songs;
create policy "Owners and admins can delete songs" on public.songs
  for delete to authenticated
  using (owner_id = (select auth.uid()) or public.is_library_admin());

create table if not exists public.user_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, song_id)
);
alter table public.user_favorites enable row level security;
grant select, insert, delete on table public.user_favorites to authenticated;
drop policy if exists "Users manage their own favorites" on public.user_favorites;
create policy "Users manage their own favorites" on public.user_favorites
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table if not exists public.user_playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  song_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
alter table public.user_playlists enable row level security;
grant select, insert, update, delete on table public.user_playlists to authenticated;
drop policy if exists "Users manage their own playlists" on public.user_playlists;
create policy "Users manage their own playlists" on public.user_playlists
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table if not exists public.listening_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  played_at timestamptz not null default now()
);
alter table public.listening_events enable row level security;
grant select, insert on table public.listening_events to authenticated;
drop policy if exists "Users add and read their listening history" on public.listening_events;
create policy "Users add and read their listening history" on public.listening_events
  for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Users add own listening events" on public.listening_events;
create policy "Users add own listening events" on public.listening_events
  for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Admins read listening events" on public.listening_events;
create policy "Admins read listening events" on public.listening_events
  for select to authenticated
  using (public.is_library_admin());

insert into storage.buckets (id, name, public)
values ('music-files', 'music-files', false)
on conflict (id) do nothing;

drop policy if exists "Users can upload into their own folder" on storage.objects;
create policy "Users can upload into their own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'music-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can read files in their own folder" on storage.objects;
create policy "Users can read files in their own folder" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'music-files'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.is_library_admin()
      or exists (
        select 1 from public.songs
        where public.songs.file_path = storage.objects.name
          and public.songs.visibility = 'public'
      )
    )
  );

drop policy if exists "Users can delete files in their own folder" on storage.objects;
create policy "Users can delete files in their own folder" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'music-files'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_library_admin())
  );

-- FIRST ADMIN SETUP:
-- 1. Sign up through the website and verify that account's email.
-- 2. In the SQL Editor, replace YOUR-EMAIL below with that account's email
--    and run this statement once:
-- update public.profiles set role = 'admin', is_owner = true where email = 'YOUR-EMAIL';
