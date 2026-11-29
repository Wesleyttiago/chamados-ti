begin;
create function app_private.set_service_ticket_priority(p_org uuid,p_id bigint,p_priority text)
returns void language plpgsql security definer set search_path='' as $$
declare v_ticket public.service_tickets%rowtype; v_role text:=app_private.member_role(p_org);
begin
 if v_role is null or v_role not in ('admin','manager','technician') then raise exception 'Access denied' using errcode='42501'; end if;
 select * into v_ticket from public.service_tickets where organization_id=p_org and id=p_id for update;
 if not found or (v_role='technician' and v_ticket.assigned_id is distinct from auth.uid()) then raise exception 'Access denied' using errcode='42501'; end if;
 if p_priority is null or p_priority not in ('alta','media','baixa') or v_ticket.status='resolvido' then raise exception 'Invalid priority change' using errcode='22023'; end if;
 if v_ticket.priority=p_priority then return; end if;
 update public.service_tickets set priority=p_priority,updated_at=now() where organization_id=p_org and id=p_id;
 insert into public.service_ticket_events(organization_id,ticket_id,actor_id,kind,message) values(p_org,p_id,auth.uid(),'comment','Prioridade atualizada: '||v_ticket.priority||' → '||p_priority||'.');
 insert into public.service_audit(organization_id,actor_id,action,target) values(p_org,auth.uid(),'ticket.priority_changed',p_id::text||':'||p_priority);
end $$;
revoke all on function app_private.set_service_ticket_priority(uuid,bigint,text) from public,anon,authenticated;
grant execute on function app_private.set_service_ticket_priority(uuid,bigint,text) to authenticated;
create function public.set_service_ticket_priority(p_org uuid,p_id bigint,p_priority text)
returns void language sql security invoker set search_path='' as $$ select app_private.set_service_ticket_priority(p_org,p_id,p_priority) $$;
revoke all on function public.set_service_ticket_priority(uuid,bigint,text) from public,anon,authenticated;
grant execute on function public.set_service_ticket_priority(uuid,bigint,text) to authenticated;
commit;