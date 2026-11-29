-- Run only against a disposable local Supabase database after applying the migration.
-- All fixture rows are rolled back. A failed assertion aborts the test.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('f0000000-0000-4000-8000-000000000001','admin-a@example.invalid',now()),
 ('f0000000-0000-4000-8000-000000000002','admin-b@example.invalid',now()),
 ('f0000000-0000-4000-8000-000000000003','requester@example.invalid',now()),
 ('f0000000-0000-4000-8000-000000000004','tech@example.invalid',now()),
 ('f0000000-0000-4000-8000-000000000005','other@example.invalid',now());

set local role authenticated;
do $$
declare
 a uuid; b uuid; t bigint; hidden_id bigint; invitation text; tech_invite text;
 admin_a uuid:='f0000000-0000-4000-8000-000000000001';
 admin_b uuid:='f0000000-0000-4000-8000-000000000002';
 requester uuid:='f0000000-0000-4000-8000-000000000003';
 tech uuid:='f0000000-0000-4000-8000-000000000004';
 other_user uuid:='f0000000-0000-4000-8000-000000000005';
begin
 perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_a,'role','authenticated','aal','aal1')::text,true);
 begin
  perform public.register_organization('Test A','Test A Ltda','Admin A');
  raise exception 'FAIL: organization registration without MFA';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_a,'role','authenticated','aal','aal2')::text,true);
 a:=public.register_organization('Test A','Test A Ltda','Admin A');
 invitation:=public.issue_organization_invite(a,'requester@example.invalid','requester');
 tech_invite:=public.issue_organization_invite(a,'tech@example.invalid','technician');
 hidden_id:=public.create_service_ticket(a,'Chamado de outra pessoa','Descrição de teste para isolamento','hardware');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',other_user,'role','authenticated','aal','aal1')::text,true);
 begin
  perform public.accept_organization_invite(invitation,'Outra pessoa');
  raise exception 'FAIL: stolen invite accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',requester,'role','authenticated','aal','aal1')::text,true);
 if public.accept_organization_invite(invitation,'Solicitante')<>a then raise exception 'FAIL: invite'; end if;
 t:=public.create_service_ticket(a,'Meu computador não liga','Descrição do computador de teste','hardware');
 if exists(select 1 from public.service_tickets where id=hidden_id) then raise exception 'FAIL: requester reads another ticket'; end if;
 begin
  perform public.issue_organization_invite(a,'other@example.invalid','admin');
  raise exception 'FAIL: requester issues invite';
 exception when insufficient_privilege then null; end;
 begin
  perform public.comment_service_ticket(a,t,'Nota privada não autorizada',true);
  raise exception 'FAIL: requester writes internal note';
 exception when insufficient_privilege then null; end;
 begin
  update public.memberships set role='admin' where user_id=requester;
  raise exception 'FAIL: direct membership update';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',tech,'role','authenticated','aal','aal1')::text,true);
 begin
  perform public.accept_organization_invite(tech_invite,'Técnico');
  raise exception 'FAIL: privileged invite without MFA';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',tech,'role','authenticated','aal','aal2')::text,true);
 perform public.accept_organization_invite(tech_invite,'Técnico');
 perform public.assign_service_ticket(a,t,tech);
 perform public.transition_service_ticket(a,t,'em_andamento');
 perform public.set_service_ticket_priority(a,t,'alta');
 if (public.service_dashboard(a)->'totals'->>'alta')::int<>1 then raise exception 'FAIL: priority dashboard'; end if;
 perform public.comment_service_ticket(a,t,'Nota interna de teste',true);
 perform public.transition_service_ticket(a,t,'resolvido','Equipamento reparado com sucesso.');
 if not exists(select 1 from public.service_tickets where id=t and status='resolvido') then raise exception 'FAIL: workflow'; end if;
 if (public.service_dashboard(a)->'totals'->>'total')::int<>2 then raise exception 'FAIL: dashboard totals'; end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',tech,'role','authenticated','aal','aal1')::text,true);
 if exists(select 1 from public.service_tickets where organization_id=a) then raise exception 'FAIL: technician bypasses MFA'; end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',requester,'role','authenticated','aal','aal1')::text,true);
 if not exists(select 1 from public.service_tickets where id=t and status='resolvido') then raise exception 'FAIL: requester cannot track resolution'; end if;
 if exists(select 1 from public.service_ticket_events where ticket_id=t and visibility='internal') then raise exception 'FAIL: private note leaked'; end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_b,'role','authenticated','aal','aal2')::text,true);
 b:=public.register_organization('Test B','Test B Ltda','Admin B');
 if exists(select 1 from public.service_tickets where organization_id=a) then raise exception 'FAIL: cross-tenant SELECT'; end if;
 begin
  perform public.service_dashboard(a);
  raise exception 'FAIL: dashboard cross-tenant access';
 exception when insufficient_privilege then null; end;
 if (public.service_dashboard(b)->'totals'->>'total')::int<>0 then raise exception 'FAIL: empty dashboard'; end if;
 begin
  perform public.transition_service_ticket(a,t,'aberto');
  raise exception 'FAIL: cross-tenant RPC';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_a,'role','authenticated','aal','aal2')::text,true);
 perform public.deactivate_organization_member(a,requester);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',requester,'role','authenticated','aal','aal1')::text,true);
 if exists(select 1 from public.service_tickets where id=t) then raise exception 'FAIL: inactive membership retains access'; end if;
 raise notice 'PASS: cloud tenant isolation, MFA, invitations, workflow, and revocation';
end $$;
reset role;
rollback;
