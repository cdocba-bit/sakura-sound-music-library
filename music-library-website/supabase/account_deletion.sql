-- Run this once in Supabase → SQL Editor to enable the new Delete account button.
-- Only the Library Owner can delete a non-owner account. Accounts with uploaded
-- songs must have those songs removed from the Music library first.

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
