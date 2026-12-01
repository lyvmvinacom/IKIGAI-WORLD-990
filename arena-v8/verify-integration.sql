begin;
-- Fixed-open clock only inside this rollback, so wallet/room regressions run at any hour.
create or replace function ikigai_arena_private.window_at(p_at timestamptz) returns jsonb
language sql stable set search_path='' as $$ select jsonb_build_object('schedule_open',true,'server_now',p_at,'closes_at',p_at+interval '1 hour','next_open_at',null,'timezone','Asia/Ho_Chi_Minh') $$;
do $test$
declare h uuid:=gen_random_uuid();g uuid:=gen_random_uuid();o uuid:=gen_random_uuid();u uuid;
 c jsonb;r text;v jsonb;bal integer;it record;blocked boolean;who jsonb;
begin
 foreach u in array array[h,g,o] loop
  insert into auth.users(id,raw_app_meta_data,raw_user_meta_data,is_anonymous,created_at,updated_at)
   values(u,'{"provider":"email","providers":["email"]}','{}',false,now(),now());
  insert into public.ikigai_world_profiles(user_id,nickname,role,coins) values(u,'Arena integration QA','student',50000)
   on conflict(user_id) do update set coins=50000,role='student';
  insert into private.ikigai_registrations(user_id,status) values(u,'approved')
   on conflict(user_id) do update set status='approved';
 end loop;
 perform set_config('request.jwt.claim.sub',h::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',h,'role','authenticated','app_metadata','{}'::jsonb)::text,true);
 c:=public.ikigai_arena_context();
 if c->'appearance'->>'weapon_id'<>'WPN001' or not(c->'owned' ? 'WPN001') then raise exception 'TEST_DEFAULT_AK';end if;
 blocked:=false;begin perform public.ikigai_shop_equip('weapon','WPN004');exception when others then if sqlerrm like '%NOT_OWNED%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'TEST_OWNERSHIP';end if;
 update ikigai_shop_private.catalog set published=true where kind='weapon';
 blocked:=false;begin perform public.ikigai_shop_purchase('WPN002',2999);exception when others then if sqlerrm like '%PRICE_CHANGED%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'TEST_PRICE_CHECK';end if;
 update public.ikigai_world_profiles set coins=100 where user_id=h;
 blocked:=false;begin perform public.ikigai_shop_purchase('WPN005',12000);exception when others then if sqlerrm like '%INSUFFICIENT_COINS%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'TEST_BALANCE_CHECK';end if;
 update public.ikigai_world_profiles set coins=50000 where user_id=h;
 for it in select id,price from ikigai_shop_private.catalog where kind='weapon' order by price loop
  perform public.ikigai_shop_purchase(it.id,it.price);
 end loop;
 select coins into bal from public.ikigai_world_profiles where user_id=h;
 if bal<>22000 then raise exception 'TEST_PRICES_TOTAL: %',bal;end if;
 perform public.ikigai_shop_purchase('WPN005',12000);
 if (select coins from public.ikigai_world_profiles where user_id=h)<>22000 or
  (select count(*) from ikigai_shop_private.ledger where user_id=h)<>4 then raise exception 'TEST_IDEMPOTENT_PURCHASE';end if;
 insert into ikigai_shop_private.inventory(user_id,item_id) values(h,'VIP001'),(h,'PET001');
 perform public.ikigai_shop_equip('character','VIP001');
 perform public.ikigai_shop_equip('pet','PET001');
 perform public.ikigai_shop_equip('weapon','WPN005');
 c:=public.ikigai_arena_context();who:=c->'appearance';
 if who->>'weapon_id'<>'WPN005' or who->>'character_id'<>'VIP001' or who->>'pet_id'<>'PET001' then raise exception 'TEST_THREE_EQUIPMENT_SLOTS';end if;
 perform public.ikigai_shop_equip('weapon','WPN001');
 c:=public.ikigai_arena_context();
 if c->'appearance'->>'weapon_id'<>'WPN001' or c->'appearance'->>'pet_id'<>'PET001' then raise exception 'TEST_RESET_DEFAULT';end if;
 perform public.ikigai_shop_equip('weapon','WPN005');
 r:=public.ikigai_arena_create()->>'room';
 blocked:=false;begin perform public.ikigai_arena_join(r);exception when others then if sqlerrm like '%CANNOT_JOIN_SELF%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'TEST_SELF_JOIN';end if;
 perform set_config('request.jwt.claim.sub',g::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',g,'role','authenticated')::text,true);
 c:=public.ikigai_arena_join(r);
 if c->'appearances'->0->>'weapon_id'<>'WPN005' or c->'appearances'->1->>'weapon_id'<>'WPN001' then raise exception 'TEST_ROOM_LOADOUTS';end if;
 perform public.ikigai_arena_send(r,'{"type":"ready","name":"forged","weapon":4}');
 perform set_config('request.jwt.claim.sub',h::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',h,'role','authenticated')::text,true);
 c:=public.ikigai_arena_poll(r,0);
 if c->'events'->0->'data'->>'weapon'<>'0' or c->'events'->0->'data'->>'name'='forged' then raise exception 'TEST_SERVER_VERIFIED_LOADOUT';end if;
 perform public.ikigai_arena_send(r,'{"type":"view","view":{"names":["forged","forged"],"weapons":[1,4],"appearances":[]}}');
 perform set_config('request.jwt.claim.sub',g::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',g,'role','authenticated')::text,true);
 c:=public.ikigai_arena_poll(r,0);
 if c->'events'->0->'data'->'view'->'weapons'<>'[4,0]'::jsonb then raise exception 'TEST_VIEW_LOADOUT_VERIFICATION';end if;
 perform public.ikigai_arena_send(r,'{"type":"chat","match":"qa","text":"こんにちは！"}');
 perform public.ikigai_arena_send(r,'{"type":"turn_done","match":"qa","round":0}');
 blocked:=false;begin perform public.ikigai_arena_send(r,jsonb_build_object('type','chat','text',repeat('x',81)));exception when others then if sqlerrm like '%INVALID_CHAT%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'TEST_CHAT_LENGTH';end if;
 perform set_config('request.jwt.claim.sub',o::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',o,'role','authenticated')::text,true);
 blocked:=false;begin perform public.ikigai_arena_poll(r,0);exception when others then if sqlerrm like '%ROOM_NOT_FOUND%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'TEST_ROOM_ISOLATION';end if;
 update private.ikigai_registrations set status='pending' where user_id=o;
 blocked:=false;begin perform public.ikigai_arena_context();exception when others then if sqlerrm like '%ACCOUNT_NOT_APPROVED%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'TEST_APPROVAL_REQUIRED';end if;
 if has_function_privilege('anon','public.ikigai_arena_create()','execute') or has_function_privilege('anon','public.ikigai_arena_poll(text,bigint)','execute') then raise exception 'TEST_ANON_DENIED';end if;
 if not has_function_privilege('authenticated','public.ikigai_arena_send(text,jsonb)','execute') then raise exception 'TEST_AUTH_RPC';end if;
 if has_function_privilege('authenticated','ikigai_arena_private.look(uuid)','execute') then raise exception 'TEST_INTERNAL_HELPER_PRIVATE';end if;
 perform set_config('request.jwt.claim.sub',h::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',h,'role','authenticated')::text,true);
 update ikigai_arena_private.rooms set guest_seen=clock_timestamp()-interval '46 seconds' where code=r;
 c:=public.ikigai_arena_poll(r,0);
 if not (c->>'closed')::boolean then raise exception 'TEST_MISSING_HEARTBEAT';end if;
 delete from public.ikigai_world_profiles where user_id=h;
 if exists(select 1 from ikigai_arena_private.rooms where code=r) or exists(select 1 from ikigai_arena_private.events where room=r) then raise exception 'TEST_ACCOUNT_REMOVAL_CLEANUP';end if;
end $test$;
rollback;
select 'passed' as result,'AK default, ownership, prices, wallet locking, duplicate purchase, character/pet/weapon slots, room isolation, verified loadouts, chat, turn acknowledgements approved-account permissions, missing heartbeat and account-removal cleanup' as checks;
