create or replace function inboxy_private.bootstrap() returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();begin
if u is null then raise exception 'Sign in required';end if;
insert into public.profiles(id,display_name) select u,coalesce(nullif(raw_user_meta_data->>'display_name',''),split_part(email,'@',1)) from auth.users where id=u on conflict do nothing;
insert into public.workspace_members(workspace_id,user_id,role) select a.workspace_id,u,a.role from public.workspace_access a join auth.users us on us.id=u and lower(us.email)=a.email where us.email_confirmed_at is not null on conflict do nothing;
with added as (
insert into public.people(workspace_id,id,data) select m.workspace_id,u::text,jsonb_build_object('id',u::text,'name',p.display_name,'email',us.email,'role',case when m.role in ('owner','admin') then 'Admin' else 'Member' end) from public.workspace_members m join public.profiles p on p.id=u join auth.users us on us.id=u where m.user_id=u and not exists (
 select 1 from public.people existing
 where existing.workspace_id=m.workspace_id and lower(trim(existing.data->>'email'))=lower(us.email)
) on conflict do nothing returning workspace_id
) update public.workspaces set revision=revision+1 where id in (select workspace_id from added);
end$$;
