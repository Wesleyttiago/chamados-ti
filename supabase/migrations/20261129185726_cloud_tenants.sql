-- Cloud foundation for a separate Supabase project. Never migrate the local demo automatically.
begin;
create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;
grant usage on schema app_private to authenticated;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  legal_name text not null check (char_length(trim(legal_name)) between 2 and 180),
  cnpj text unique check (cnpj is null or cnpj ~ '^[0-9A-Z]{12}[0-9]{2}$'),
  timezone text not null default 'America/Recife',
  state text not null default 'active' check (state in ('active','suspended')),
  created_at timestamptz not null default now()
);
create table public.memberships (
  organization_id uuid not null references public.organizations(id),
  user_id uuid not null references auth.users(id),
  role text not null check (role in ('admin','manager','technician','requester')),
  display_name text not null check (char_length(trim(display_name)) between 2 and 100),
  department text not null default '' check (char_length(department)<=80),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (organization_id,user_id)
);
create index memberships_user_idx on public.memberships(user_id,organization_id);
create table public.organization_invites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  email text not null check (char_length(email)<=254),
  role text not null check (role in ('admin','manager','technician','requester')),
  token_hash text not null unique,
  expires_at timestamptz not null default now()+interval '48 hours',
  used_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create table public.service_tickets (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id),
  requester_id uuid not null,
  assigned_id uuid,
  title text not null check (char_length(trim(title)) between 6 and 100),
  description text not null check (char_length(trim(description)) between 10 and 2000),
  category text not null check (category in ('hardware','software','rede','acesso')),
  priority text not null default 'media' check (priority in ('alta','media','baixa')),
  status text not null default 'aberto' check (status in ('aberto','em_andamento','resolvido')),
  resolution text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  foreign key (organization_id,requester_id) references public.memberships(organization_id,user_id),
  foreign key (organization_id,assigned_id) references public.memberships(organization_id,user_id)
);
create index service_tickets_queue_idx on public.service_tickets(organization_id,status,priority,updated_at desc);
create index service_tickets_requester_idx on public.service_tickets(organization_id,requester_id);
create table public.service_ticket_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  ticket_id bigint not null,
  actor_id uuid not null,
  kind text not null check (kind in ('create','comment','status','assign')),
  visibility text not null default 'public' check (visibility in ('public','internal')),
  message text not null check (char_length(trim(message)) between 1 and 2000),
  status_from text,
  status_to text,
  created_at timestamptz not null default now(),
  foreign key (organization_id,ticket_id) references public.service_tickets(organization_id,id),
  foreign key (organization_id,actor_id) references public.memberships(organization_id,user_id)
);
create index service_ticket_events_ticket_idx on public.service_ticket_events(organization_id,ticket_id,created_at);
create table public.service_audit (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id),
  actor_id uuid not null references auth.users(id),
  action text not null,
  target text not null,
  created_at timestamptz not null default now()
);
create index service_audit_org_idx on public.service_audit(organization_id,created_at desc);

-- Auth claims come from the verified Supabase JWT, not from editable user metadata.
create function app_private.verified_user() returns boolean
language sql stable security definer set search_path = ''
as $$ select auth.uid() is not null
  and coalesce(auth.jwt()->>'is_anonymous','false') <> 'true'
  and exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and u.email is not null) $$;
create function app_private.member_role(p_org uuid) returns text
language sql stable security definer set search_path = ''
as $$ select m.role from public.memberships m join public.organizations o on o.id=m.organization_id
where m.organization_id=p_org and m.user_id=auth.uid() and m.active and o.state='active'
and app_private.verified_user()
and (m.role='requester' or auth.jwt()->>'aal'='aal2') $$;
create function app_private.can_read_ticket(p_org uuid,p_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.service_tickets t where t.organization_id=p_org and t.id=p_id
and (app_private.member_role(p_org) in ('admin','manager','technician') or
(app_private.member_role(p_org)='requester' and t.requester_id=auth.uid()))) $$;
revoke all on function app_private.verified_user() from public, anon, authenticated;
revoke all on function app_private.member_role(uuid) from public, anon, authenticated;
revoke all on function app_private.can_read_ticket(uuid,bigint) from public, anon, authenticated;
grant execute on function app_private.member_role(uuid),app_private.can_read_ticket(uuid,bigint) to authenticated;

alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.organization_invites enable row level security;
alter table public.service_tickets enable row level security;
alter table public.service_ticket_events enable row level security;
alter table public.service_audit enable row level security;
revoke all on public.organizations,public.memberships,public.organization_invites,public.service_tickets,public.service_ticket_events,public.service_audit from public,anon,authenticated;
grant select on public.organizations,public.memberships,public.service_tickets,public.service_ticket_events,public.service_audit to authenticated;
create policy org_read on public.organizations for select to authenticated using (app_private.member_role(id) is not null);
create policy member_read on public.memberships for select to authenticated using (
 app_private.member_role(organization_id) is not null and
 (user_id=auth.uid() or app_private.member_role(organization_id) in ('admin','manager'))
);
create policy ticket_read on public.service_tickets for select to authenticated using (
 app_private.member_role(organization_id) in ('admin','manager','technician') or
 (app_private.member_role(organization_id)='requester' and requester_id=auth.uid())
);
create policy event_read on public.service_ticket_events for select to authenticated using (
 app_private.can_read_ticket(organization_id,ticket_id)
 and (visibility='public' or app_private.member_role(organization_id) in ('admin','manager','technician'))
);
create policy audit_read on public.service_audit for select to authenticated using (app_private.member_role(organization_id)='admin');
-- Invites have no client grants or policies; all writes are explicit, checked RPCs.

create function public.register_organization(p_name text,p_legal_name text,p_display_name text,p_cnpj text default null,p_timezone text default 'America/Recife')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
 if not app_private.verified_user() or coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'Verified email and MFA required' using errcode='42501'; end if;
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=p_timezone) then raise exception 'Invalid timezone' using errcode='22023'; end if;
 insert into public.organizations(name,legal_name,cnpj,timezone) values(trim(p_name),trim(p_legal_name),nullif(upper(trim(p_cnpj)),''),p_timezone) returning id into v_org;
 insert into public.memberships(organization_id,user_id,role,display_name) values(v_org,auth.uid(),'admin',trim(p_display_name));
 insert into public.service_audit(organization_id,actor_id,action,target) values(v_org,auth.uid(),'organization.created',v_org::text);
 return v_org;
end $$;

create function public.issue_organization_invite(p_org uuid,p_email text,p_role text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_token text; v_invite_id uuid; v_email text:=lower(trim(p_email));
begin
 if app_private.member_role(p_org) is distinct from 'admin' then raise exception 'Access denied' using errcode='42501'; end if;
 if p_role is null or p_role not in ('admin','manager','technician','requester') or v_email is null or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Invalid invite' using errcode='22023'; end if;
 v_token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into public.organization_invites(organization_id,email,role,token_hash,created_by)
 values(p_org,v_email,p_role,encode(sha256(convert_to(v_token,'UTF8')),'hex'),auth.uid()) returning id into v_invite_id;
 insert into public.service_audit(organization_id,actor_id,action,target) values(p_org,auth.uid(),'invite.issued',v_invite_id::text);
 return v_token;
end $$;

create function public.accept_organization_invite(p_token text,p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_inv public.organization_invites%rowtype; v_email text;
begin
 if not app_private.verified_user() then raise exception 'Verified email required' using errcode='42501'; end if;
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'Invalid or expired invite' using errcode='42501'; end if;
 select lower(email) into v_email from auth.users where id=auth.uid();
 select * into v_inv from public.organization_invites where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') and used_at is null and expires_at>now() and email=v_email for update;
 if not found then raise exception 'Invalid or expired invite' using errcode='42501'; end if;
 if not exists(select 1 from public.organizations where id=v_inv.organization_id and state='active') then raise exception 'Invalid or expired invite' using errcode='42501'; end if;
 if v_inv.role<>'requester' and coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'MFA required' using errcode='42501'; end if;
 -- No upsert: an invite cannot silently elevate or reactivate an existing membership.
 insert into public.memberships(organization_id,user_id,role,display_name) values(v_inv.organization_id,auth.uid(),v_inv.role,trim(p_display_name));
 update public.organization_invites set used_at=now() where id=v_inv.id;
 insert into public.service_audit(organization_id,actor_id,action,target) values(v_inv.organization_id,auth.uid(),'invite.accepted',v_inv.id::text);
 return v_inv.organization_id;
end $$;

create function public.create_service_ticket(p_org uuid,p_title text,p_description text,p_category text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
 if app_private.member_role(p_org) is null then raise exception 'Access denied' using errcode='42501'; end if;
 insert into public.service_tickets(organization_id,requester_id,title,description,category) values(p_org,auth.uid(),trim(p_title),trim(p_description),p_category) returning id into v_id;
 insert into public.service_ticket_events(organization_id,ticket_id,actor_id,kind,message) values(p_org,v_id,auth.uid(),'create','Chamado aberto.');
 insert into public.service_audit(organization_id,actor_id,action,target) values(p_org,auth.uid(),'ticket.created',v_id::text);
 return v_id;
end $$;

create function public.comment_service_ticket(p_org uuid,p_id bigint,p_message text,p_internal boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_role text:=app_private.member_role(p_org);
begin
 if not app_private.can_read_ticket(p_org,p_id) or (coalesce(p_internal,false) and v_role not in ('admin','manager','technician')) then raise exception 'Access denied' using errcode='42501'; end if;
 insert into public.service_ticket_events(organization_id,ticket_id,actor_id,kind,visibility,message) values(p_org,p_id,auth.uid(),'comment',case when p_internal then 'internal' else 'public' end,trim(p_message)) returning id into v_id;
 update public.service_tickets set updated_at=now() where organization_id=p_org and id=p_id;
 return v_id;
end $$;

create function public.assign_service_ticket(p_org uuid,p_id bigint,p_assignee uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_ticket public.service_tickets%rowtype; v_role text:=app_private.member_role(p_org);
begin
 if v_role is null or v_role not in ('admin','manager','technician') then raise exception 'Access denied' using errcode='42501'; end if;
 select * into v_ticket from public.service_tickets where organization_id=p_org and id=p_id for update;
 if not found then raise exception 'Access denied' using errcode='42501'; end if;
 if v_ticket.status='resolvido' then raise exception 'Ticket already resolved' using errcode='22023'; end if;
 if v_role='technician' and (p_assignee is distinct from auth.uid() or (v_ticket.assigned_id is not null and v_ticket.assigned_id<>auth.uid())) then raise exception 'Access denied' using errcode='42501'; end if;
 if not exists(select 1 from public.memberships where organization_id=p_org and user_id=p_assignee and active and role in ('admin','manager','technician')) then raise exception 'Invalid assignee' using errcode='22023'; end if;
 update public.service_tickets set assigned_id=p_assignee,updated_at=now() where organization_id=p_org and id=p_id;
 insert into public.service_ticket_events(organization_id,ticket_id,actor_id,kind,message) values(p_org,p_id,auth.uid(),'assign','Responsável pelo atendimento definido.');
 insert into public.service_audit(organization_id,actor_id,action,target) values(p_org,auth.uid(),'ticket.assigned',p_id::text||':'||p_assignee::text);
end $$;

create function public.transition_service_ticket(p_org uuid,p_id bigint,p_status text,p_resolution text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare v_ticket public.service_tickets%rowtype; v_role text:=app_private.member_role(p_org);
begin
 if v_role is null or v_role not in ('admin','manager','technician') then raise exception 'Access denied' using errcode='42501'; end if;
 select * into v_ticket from public.service_tickets where organization_id=p_org and id=p_id for update;
 if not found or (v_role='technician' and v_ticket.assigned_id is distinct from auth.uid()) then raise exception 'Access denied' using errcode='42501'; end if;
 if p_status is null or not ((v_ticket.status='aberto' and p_status='em_andamento') or (v_ticket.status='em_andamento' and p_status in ('aberto','resolvido')) or (v_ticket.status='resolvido' and p_status='aberto')) then raise exception 'Invalid transition' using errcode='22023'; end if;
 if p_status='em_andamento' and v_ticket.assigned_id is null then raise exception 'Assign a technician first' using errcode='22023'; end if;
 if p_status='resolvido' and (p_resolution is null or char_length(trim(p_resolution)) not between 10 and 1000) then raise exception 'Resolution required' using errcode='22023'; end if;
 update public.service_tickets set status=p_status,resolution=case when p_status='resolvido' then trim(p_resolution) else '' end,updated_at=now() where organization_id=p_org and id=p_id;
 insert into public.service_ticket_events(organization_id,ticket_id,actor_id,kind,message,status_from,status_to) values(p_org,p_id,auth.uid(),'status','Status atualizado.',v_ticket.status,p_status);
 insert into public.service_audit(organization_id,actor_id,action,target) values(p_org,auth.uid(),'ticket.status_changed',p_id::text||':'||p_status);
end $$;

revoke all on function public.register_organization(text,text,text,text,text),public.issue_organization_invite(uuid,text,text),public.accept_organization_invite(text,text),public.create_service_ticket(uuid,text,text,text),public.comment_service_ticket(uuid,bigint,text,boolean),public.assign_service_ticket(uuid,bigint,uuid),public.transition_service_ticket(uuid,bigint,text,text) from public,anon,authenticated;
grant execute on function public.register_organization(text,text,text,text,text),public.issue_organization_invite(uuid,text,text),public.accept_organization_invite(text,text),public.create_service_ticket(uuid,text,text,text),public.comment_service_ticket(uuid,bigint,text,boolean),public.assign_service_ticket(uuid,bigint,uuid),public.transition_service_ticket(uuid,bigint,text,text) to authenticated;
-- Admin can deactivate a membership immediately; never remove the last active admin.
create function public.deactivate_organization_member(p_org uuid,p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_member public.memberships%rowtype;
begin
 if app_private.member_role(p_org) is distinct from 'admin' then raise exception 'Access denied' using errcode='42501'; end if;
 perform 1 from public.organizations where id=p_org for update;
 if app_private.member_role(p_org) is distinct from 'admin' then raise exception 'Access denied' using errcode='42501'; end if;
 select * into v_member from public.memberships where organization_id=p_org and user_id=p_user and active for update;
 if not found then raise exception 'Member not found' using errcode='22023'; end if;
 if v_member.role='admin' and not exists(select 1 from public.memberships where organization_id=p_org and active and role='admin' and user_id<>p_user) then raise exception 'Cannot deactivate last administrator' using errcode='22023'; end if;
 update public.memberships set active=false where organization_id=p_org and user_id=p_user;
 insert into public.service_audit(organization_id,actor_id,action,target) values(p_org,auth.uid(),'membership.deactivated',p_user::text);
end $$;
revoke all on function public.deactivate_organization_member(uuid,uuid) from public,anon,authenticated;
grant execute on function public.deactivate_organization_member(uuid,uuid) to authenticated;
commit;
