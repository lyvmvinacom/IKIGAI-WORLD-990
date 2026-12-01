begin;
do $test$
declare day_index integer; at_time time; w jsonb; at_stamp timestamptz; expected boolean;
 s uuid:=gen_random_uuid();t uuid:=gen_random_uuid();p uuid:=gen_random_uuid();u uuid;
 c jsonb;room text;statement text;denied boolean;
begin
 -- Monday 30/11 through Sunday 06/12, including both sides of each boundary.
 for day_index in 0..6 loop
  foreach at_time in array array[time '00:00',time '06:59:59.999',time '07:00',time '16:59:59.999',time '17:00',time '18:59:59.999',time '19:00',time '21:59:59.999',time '22:00',time '23:59:59.999'] loop
   at_stamp:=((date '2026-11-30'+day_index)+at_time) at time zone 'Asia/Ho_Chi_Minh';
   w:=ikigai_arena_private.window_at(at_stamp);
   expected:=day_index=6 or at_time<time '07:00' or (at_time>=time '17:00' and at_time<time '19:00') or at_time>=time '22:00';
   if (w->>'schedule_open')::boolean<>expected then raise exception 'TEST_CALENDAR: % %',day_index,at_time;end if;
   if expected and (w->>'closes_at')::timestamptz<=at_stamp then raise exception 'TEST_FUTURE_CLOSE';end if;
   if not expected and (w->>'next_open_at')::timestamptz<=at_stamp then raise exception 'TEST_FUTURE_OPEN';end if;
  end loop;
 end loop;
 w:=ikigai_arena_private.window_at('2026-12-05 22:00+07');
 if (w->>'closes_at')::timestamptz<>'2026-12-07 07:00+07'::timestamptz then raise exception 'TEST_SATURDAY_SUNDAY_CONTINUITY';end if;
 w:=ikigai_arena_private.window_at('2026-12-06 23:59:59+07');
 if (w->>'closes_at')::timestamptz<>'2026-12-07 07:00+07'::timestamptz then raise exception 'TEST_SUNDAY_MONDAY';end if;
 w:=ikigai_arena_private.window_at('2026-12-07 07:00+07');
 if (w->>'next_open_at')::timestamptz<>'2026-12-07 17:00+07'::timestamptz then raise exception 'TEST_MONDAY_REOPEN';end if;
 perform set_config('TimeZone','America/New_York',true);
 if not (ikigai_arena_private.window_at('2026-12-01 17:00+07')->>'schedule_open')::boolean then raise exception 'TEST_SERVER_TIMEZONE_INDEPENDENCE';end if;
 if has_function_privilege('anon','public.ikigai_arena_access()','execute') or has_function_privilege('authenticated','ikigai_arena_private.window_at(timestamptz)','execute') then raise exception 'TEST_PRIVATE_CLOCK';end if;

 foreach u in array array[s,t,p] loop
  insert into auth.users(id,raw_app_meta_data,raw_user_meta_data,is_anonymous,created_at,updated_at)
   values(u,jsonb_build_object('provider','email','providers',jsonb_build_array('email'),'role',case when u=t then 'teacher' else 'student' end),'{"role":"teacher"}',false,now(),now());
  insert into public.ikigai_world_profiles(user_id,nickname,role,coins) values(u,'Arena hours QA','teacher',0);
  insert into private.ikigai_registrations(user_id,status) values(u,case when u=p then 'pending' else 'approved' end) on conflict(user_id) do update set status=excluded.status;
 end loop;
 -- Replace only inside this rolled-back transaction to exercise every live
 -- entry point outside opening hours, regardless of when the test is run.
 execute $fixture$create or replace function ikigai_arena_private.window_at(p_at timestamptz) returns jsonb language sql stable set search_path='' as $body$
  select jsonb_build_object('schedule_open',false,'server_now',p_at,'closes_at',null,'next_open_at',p_at+interval '1 hour','timezone','Asia/Ho_Chi_Minh')
 $body$$fixture$;
 perform set_config('request.jwt.claim.sub',s::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',s,'role','authenticated','app_metadata',jsonb_build_object('role','teacher'))::text,true);
 c:=public.ikigai_arena_access();
 if (c->>'allowed')::boolean or (c->>'teacher')::boolean then raise exception 'TEST_SPOOFED_TEACHER';end if;
 foreach statement in array array['select public.ikigai_arena_context()','select public.ikigai_arena_create()',
  'select public.ikigai_arena_join(''123456'')','select public.ikigai_arena_poll(''123456'',0)',
  'select public.ikigai_arena_send(''123456'',''{"type":"answer"}''::jsonb)'] loop
  denied:=false;begin execute statement;exception when others then if sqlerrm='ARENA_CLOSED' then denied:=true;else raise;end if;end;
  if not denied then raise exception 'TEST_CLOSED_RPC: %',statement;end if;
 end loop;
 perform set_config('request.jwt.claim.sub',t::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',t,'role','authenticated')::text,true);
 c:=public.ikigai_arena_access();
 if not (c->>'allowed')::boolean or not (c->>'teacher')::boolean or c->>'closes_at' is not null then raise exception 'TEST_TEACHER_UNLIMITED';end if;
 perform public.ikigai_arena_context();room:=public.ikigai_arena_create()->>'room';perform public.ikigai_arena_poll(room,0);
 perform public.ikigai_arena_send(room,'{"type":"leave"}'::jsonb);
 update auth.users set raw_app_meta_data=raw_app_meta_data||'{"role":"student"}' where id=t;
 if (public.ikigai_arena_access()->>'allowed')::boolean then raise exception 'TEST_ROLE_FROM_DATABASE';end if;
 perform set_config('request.jwt.claim.sub',p::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',p,'role','authenticated')::text,true);
 denied:=false;begin perform public.ikigai_arena_access();exception when others then if sqlerrm='ACCOUNT_NOT_APPROVED' then denied:=true;else raise;end if;end;
 if not denied then raise exception 'TEST_APPROVAL_PRESERVED';end if;
 execute $fixture$create or replace function ikigai_arena_private.window_at(p_at timestamptz) returns jsonb language sql stable set search_path='' as $body$
  select jsonb_build_object('schedule_open',true,'server_now',p_at,'closes_at',p_at+interval '1 hour','next_open_at',null,'timezone','Asia/Ho_Chi_Minh')
 $body$$fixture$;
 perform set_config('request.jwt.claim.sub',s::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',s,'role','authenticated')::text,true);
 if not (public.ikigai_arena_access()->>'allowed')::boolean then raise exception 'TEST_STUDENT_OPEN';end if;
 perform public.ikigai_arena_context();room:=public.ikigai_arena_create()->>'room';perform public.ikigai_arena_poll(room,0);
end $test$;
rollback;
select 'passed' as result,'70 weekly boundaries, Vietnam timezone, weekend continuity, closed RPCs, verified teacher bypass, approval and open entry' as checks;
