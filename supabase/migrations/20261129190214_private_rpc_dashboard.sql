begin;
alter function public.register_organization(text,text,text,text,text) set schema app_private;
revoke all on function app_private.register_organization(text,text,text,text,text) from public,anon,authenticated;
grant execute on function app_private.register_organization(text,text,text,text,text) to authenticated;
create function public.register_organization(p_name text,p_legal_name text,p_display_name text,p_cnpj text default null,p_timezone text default 'America/Recife') returns uuid
language sql security invoker set search_path = '' as $$ select app_private.register_organization(p_name,p_legal_name,p_display_name,p_cnpj,p_timezone) $$;
revoke all on function public.register_organization(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.register_organization(text,text,text,text,text) to authenticated;
alter function public.issue_organization_invite(uuid,text,text) set schema app_private;
revoke all on function app_private.issue_organization_invite(uuid,text,text) from public,anon,authenticated;
grant execute on function app_private.issue_organization_invite(uuid,text,text) to authenticated;
create function public.issue_organization_invite(p_org uuid,p_email text,p_role text) returns text
language sql security invoker set search_path = '' as $$ select app_private.issue_organization_invite(p_org,p_email,p_role) $$;
revoke all on function public.issue_organization_invite(uuid,text,text) from public,anon,authenticated;
grant execute on function public.issue_organization_invite(uuid,text,text) to authenticated;
alter function public.accept_organization_invite(text,text) set schema app_private;
revoke all on function app_private.accept_organization_invite(text,text) from public,anon,authenticated;
grant execute on function app_private.accept_organization_invite(text,text) to authenticated;
create function public.accept_organization_invite(p_token text,p_display_name text) returns uuid
language sql security invoker set search_path = '' as $$ select app_private.accept_organization_invite(p_token,p_display_name) $$;
revoke all on function public.accept_organization_invite(text,text) from public,anon,authenticated;
grant execute on function public.accept_organization_invite(text,text) to authenticated;
alter function public.create_service_ticket(uuid,text,text,text) set schema app_private;
revoke all on function app_private.create_service_ticket(uuid,text,text,text) from public,anon,authenticated;
grant execute on function app_private.create_service_ticket(uuid,text,text,text) to authenticated;
create function public.create_service_ticket(p_org uuid,p_title text,p_description text,p_category text) returns bigint
language sql security invoker set search_path = '' as $$ select app_private.create_service_ticket(p_org,p_title,p_description,p_category) $$;
revoke all on function public.create_service_ticket(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.create_service_ticket(uuid,text,text,text) to authenticated;
alter function public.comment_service_ticket(uuid,bigint,text,boolean) set schema app_private;
revoke all on function app_private.comment_service_ticket(uuid,bigint,text,boolean) from public,anon,authenticated;
grant execute on function app_private.comment_service_ticket(uuid,bigint,text,boolean) to authenticated;
create function public.comment_service_ticket(p_org uuid,p_id bigint,p_message text,p_internal boolean default false) returns uuid
language sql security invoker set search_path = '' as $$ select app_private.comment_service_ticket(p_org,p_id,p_message,p_internal) $$;
revoke all on function public.comment_service_ticket(uuid,bigint,text,boolean) from public,anon,authenticated;
grant execute on function public.comment_service_ticket(uuid,bigint,text,boolean) to authenticated;
alter function public.assign_service_ticket(uuid,bigint,uuid) set schema app_private;
revoke all on function app_private.assign_service_ticket(uuid,bigint,uuid) from public,anon,authenticated;
grant execute on function app_private.assign_service_ticket(uuid,bigint,uuid) to authenticated;
create function public.assign_service_ticket(p_org uuid,p_id bigint,p_assignee uuid) returns void
language sql security invoker set search_path = '' as $$ select app_private.assign_service_ticket(p_org,p_id,p_assignee) $$;
revoke all on function public.assign_service_ticket(uuid,bigint,uuid) from public,anon,authenticated;
grant execute on function public.assign_service_ticket(uuid,bigint,uuid) to authenticated;
alter function public.transition_service_ticket(uuid,bigint,text,text) set schema app_private;
revoke all on function app_private.transition_service_ticket(uuid,bigint,text,text) from public,anon,authenticated;
grant execute on function app_private.transition_service_ticket(uuid,bigint,text,text) to authenticated;
create function public.transition_service_ticket(p_org uuid,p_id bigint,p_status text,p_resolution text default '') returns void
language sql security invoker set search_path = '' as $$ select app_private.transition_service_ticket(p_org,p_id,p_status,p_resolution) $$;
revoke all on function public.transition_service_ticket(uuid,bigint,text,text) from public,anon,authenticated;
grant execute on function public.transition_service_ticket(uuid,bigint,text,text) to authenticated;
alter function public.deactivate_organization_member(uuid,uuid) set schema app_private;
revoke all on function app_private.deactivate_organization_member(uuid,uuid) from public,anon,authenticated;
grant execute on function app_private.deactivate_organization_member(uuid,uuid) to authenticated;
create function public.deactivate_organization_member(p_org uuid,p_user uuid) returns void
language sql security invoker set search_path = '' as $$ select app_private.deactivate_organization_member(p_org,p_user) $$;
revoke all on function public.deactivate_organization_member(uuid,uuid) from public,anon,authenticated;
grant execute on function public.deactivate_organization_member(uuid,uuid) to authenticated;
-- Aggregates run as the signed-in caller; RLS applies to all base tables.
create function public.service_dashboard(p_org uuid)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare tz text; today date; result jsonb;
begin
 if app_private.member_role(p_org) is null or app_private.member_role(p_org) not in ('admin','manager','technician') then raise exception 'Access denied' using errcode='42501'; end if;
 select timezone into tz from public.organizations where id=p_org;
 today:=(now() at time zone tz)::date;
 with tickets as (
 select * from public.service_tickets where organization_id=p_org
 ), events as (
 select * from public.service_ticket_events where organization_id=p_org and kind='status' and status_to='resolvido'
 ), days as (
 select today-i as day from generate_series(0,6) i
 ), totals as (
 select count(*) as total,count(*) filter(where status='aberto') as aberto,
 count(*) filter(where status='em_andamento') as em_andamento,
 count(*) filter(where status='resolvido') as resolvido,
 count(*) filter(where status<>'resolvido' and priority='alta') as alta,
 count(*) filter(where status<>'resolvido' and assigned_id is null) as unassigned,
 count(*) filter(where status<>'resolvido' and created_at<=now()-interval '24 hours') as older,
 count(*) filter(where (created_at at time zone tz)::date=today) as opened_today
 from tickets
 )
 select jsonb_build_object('totals',to_jsonb(totals),
 'resolved_today',(select count(*) from events where (created_at at time zone tz)::date=today),
 'days',(select jsonb_agg(jsonb_build_object('day',d.day,'opened',(select count(*) from tickets where (created_at at time zone tz)::date=d.day),'resolved',(select count(*) from events where (created_at at time zone tz)::date=d.day)) order by d.day) from days d),
 'categories',(select coalesce(jsonb_object_agg(category,n),'{}'::jsonb) from (select category,count(*) n from tickets where status<>'resolvido' group by category) c),
 'attention',(select coalesce(jsonb_agg(to_jsonb(q) order by q.rank,q.created_at,q.id),'[]'::jsonb) from (select id,title,priority,status,created_at,case priority when 'alta' then 1 when 'media' then 2 else 3 end rank from tickets where status<>'resolvido' order by rank,created_at,id limit 5) q),
 'as_of',now(),'timezone',tz) into result from totals;
 return result;
end $$;
revoke all on function public.service_dashboard(uuid) from public,anon,authenticated;
grant execute on function public.service_dashboard(uuid) to authenticated;
commit;