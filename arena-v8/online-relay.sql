create schema if not exists ikigai_arena_private;
revoke all on schema ikigai_arena_private from public,anon,authenticated;
grant usage on schema ikigai_arena_private to authenticated;
create table ikigai_arena_private.rooms(
 code text primary key check(code ~ '^[0-9]{6}$'),
 host_id uuid not null references public.ikigai_world_profiles(user_id),
 guest_id uuid references public.ikigai_world_profiles(user_id),
 created_at timestamptz not null default now(), closed boolean not null default false,
 check(guest_id is null or guest_id<>host_id)
);
create table ikigai_arena_private.events(
 seq bigint generated always as identity primary key,
 room text not null references ikigai_arena_private.rooms(code) on delete cascade,
 sender uuid not null, receiver uuid not null, payload jsonb not null,
 created_at timestamptz not null default now()
);
create index on ikigai_arena_private.events(room,receiver,seq);
create index on ikigai_arena_private.events(sender,created_at);
alter table ikigai_arena_private.rooms enable row level security;
alter table ikigai_arena_private.events enable row level security;
revoke all on all tables in schema ikigai_arena_private from public,anon,authenticated;
create function ikigai_arena_private.member() returns uuid
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); a jsonb;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'AUTH_REQUIRED';end if;
 a:=private.ikigai_account_status();
 if not coalesce((a->>'allowed')::boolean,false) then raise exception 'ACCOUNT_NOT_APPROVED';end if;
 if not exists(select 1 from public.ikigai_world_profiles where user_id=u) then raise exception 'PROFILE_REQUIRED';end if;
 return u;
end $$;
create function ikigai_arena_private.look(p_user uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('user_id',p.user_id,'name',p.nickname,'gender',p.gender,'avatar',p.avatar,
 'character_id',c.character_id,'pet_id',c.pet_id,'weapon_id',coalesce(c.weapon_id,'WPN001'),
 'weapon_index',case c.weapon_id when 'WPN002' then 1 when 'WPN003' then 3 when 'WPN004' then 2 when 'WPN005' then 4 else 0 end)
 from public.ikigai_world_profiles p left join public.ikigai_world_cosmetics c on c.user_id=p.user_id where p.user_id=p_user
$$;
create function ikigai_arena_private.context() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=ikigai_arena_private.member();
begin return jsonb_build_object('appearance',ikigai_arena_private.look(u),
 'owned',jsonb_build_array('WPN001')||coalesce((select jsonb_agg(i.item_id) from ikigai_shop_private.inventory i
 join ikigai_shop_private.catalog c on c.id=i.item_id where i.user_id=u and c.kind='weapon'),'[]'::jsonb));
end $$;
create function ikigai_arena_private.create_room() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=ikigai_arena_private.member(); c text; i integer;
begin
 for i in 1..15 loop
  c:=(100000+floor(random()*900000))::integer::text;
  begin insert into ikigai_arena_private.rooms(code,host_id) values(c,u);exit;
  exception when unique_violation then c:=null;end;
 end loop;
 if c is null then raise exception 'ROOM_BUSY';end if;
 return jsonb_build_object('room',c,'appearances',jsonb_build_array(ikigai_arena_private.look(u),null));
end $$;
create function ikigai_arena_private.join_room(p_room text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=ikigai_arena_private.member();r ikigai_arena_private.rooms%rowtype;
begin
 select * into r from ikigai_arena_private.rooms where code=p_room for update;
 if not found or r.closed or r.created_at<now()-interval '1 hour' then raise exception 'ROOM_NOT_FOUND';end if;
 if r.host_id=u then raise exception 'CANNOT_JOIN_SELF';end if;
 if r.guest_id is not null and r.guest_id<>u then raise exception 'ROOM_FULL';end if;
 update ikigai_arena_private.rooms set guest_id=u where code=p_room;
 return jsonb_build_object('room',p_room,'appearances',jsonb_build_array(ikigai_arena_private.look(r.host_id),ikigai_arena_private.look(u)));
end $$;
create function ikigai_arena_private.send(p_room text,p_message jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=ikigai_arena_private.member();r ikigai_arena_private.rooms%rowtype;
 receiver_id uuid; t text:=p_message->>'type';m jsonb:=p_message;looks jsonb;who jsonb;
begin
 select * into r from ikigai_arena_private.rooms where code=p_room for update;
 if not found or r.closed or r.created_at<now()-interval '1 hour' or u not in (r.host_id,coalesce(r.guest_id,r.host_id)) then raise exception 'ROOM_NOT_FOUND';end if;
 if jsonb_typeof(m)<>'object' or octet_length(m::text)>64000 then raise exception 'INVALID_PACKET';end if;
 if u=r.host_id then
  if t is null or t not in ('lobby','view','leave','chat') then raise exception 'INVALID_PACKET';end if;
  receiver_id:=r.guest_id;
 else
  if t is null or t not in ('ready','answer','leave','chat','turn_done') then raise exception 'INVALID_PACKET';end if;
  receiver_id:=r.host_id;
 end if;
 if (select count(*) from ikigai_arena_private.events where sender=u and created_at>clock_timestamp()-interval '1 second')>=12 then raise exception 'TOO_FAST';end if;
 who:=ikigai_arena_private.look(u);
 m:=m||jsonb_build_object('author',who);
 if t in ('lobby','ready') then m:=m||jsonb_build_object('name',who->>'name','weapon',(who->>'weapon_index')::integer,'pet',who->>'pet_id' is not null);end if;
 if t='chat' and (jsonb_typeof(m->'text')<>'string' or length(m->>'text')>80) then raise exception 'INVALID_CHAT';end if;
 if t='view' then
  if jsonb_typeof(m->'view')<>'object' then raise exception 'INVALID_PACKET';end if;
  looks:=jsonb_build_array(ikigai_arena_private.look(r.host_id),ikigai_arena_private.look(r.guest_id));
  m:=jsonb_set(m,'{view,appearances}',looks);
  m:=jsonb_set(m,'{view,names}',jsonb_build_array(looks->0->>'name',looks->1->>'name'));
  m:=jsonb_set(m,'{view,weapons}',jsonb_build_array((looks->0->>'weapon_index')::integer,(looks->1->>'weapon_index')::integer));
  m:=jsonb_set(m,'{view,pets}',jsonb_build_array(looks->0->>'pet_id' is not null,looks->1->>'pet_id' is not null));
 end if;
 if receiver_id is not null then insert into ikigai_arena_private.events(room,sender,receiver,payload) values(p_room,u,receiver_id,m);end if;
 if t='leave' then update ikigai_arena_private.rooms set closed=true where code=p_room;end if;
 return jsonb_build_object('ok',true);
end $$;
create function ikigai_arena_private.poll(p_room text,p_after bigint default 0) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=ikigai_arena_private.member();r ikigai_arena_private.rooms%rowtype;
begin
 select * into r from ikigai_arena_private.rooms where code=p_room;
 if not found or r.created_at<now()-interval '1 hour' or u not in (r.host_id,coalesce(r.guest_id,r.host_id)) then raise exception 'ROOM_NOT_FOUND';end if;
 return jsonb_build_object('closed',r.closed,'events',coalesce((select jsonb_agg(jsonb_build_object('seq',e.seq,'data',e.payload) order by e.seq)
 from (select seq,payload from ikigai_arena_private.events where room=p_room and receiver=u and seq>greatest(0,p_after) order by seq limit 100)e),'[]'::jsonb));
end $$;
revoke all on all functions in schema ikigai_arena_private from public,anon,authenticated;
grant execute on function ikigai_arena_private.context(),ikigai_arena_private.create_room(),
 ikigai_arena_private.join_room(text),ikigai_arena_private.send(text,jsonb),ikigai_arena_private.poll(text,bigint) to authenticated;
create function public.ikigai_arena_context() returns jsonb language sql security invoker set search_path='' as $$select ikigai_arena_private.context()$$;
create function public.ikigai_arena_create() returns jsonb language sql security invoker set search_path='' as $$select ikigai_arena_private.create_room()$$;
create function public.ikigai_arena_join(p_room text) returns jsonb language sql security invoker set search_path='' as $$select ikigai_arena_private.join_room(p_room)$$;
create function public.ikigai_arena_send(p_room text,p_message jsonb) returns jsonb language sql security invoker set search_path='' as $$select ikigai_arena_private.send(p_room,p_message)$$;
create function public.ikigai_arena_poll(p_room text,p_after bigint default 0) returns jsonb language sql security invoker set search_path='' as $$select ikigai_arena_private.poll(p_room,p_after)$$;
revoke all on function public.ikigai_arena_context(),public.ikigai_arena_create(),public.ikigai_arena_join(text),public.ikigai_arena_send(text,jsonb),public.ikigai_arena_poll(text,bigint) from public,anon;
grant execute on function public.ikigai_arena_context(),public.ikigai_arena_create(),public.ikigai_arena_join(text),public.ikigai_arena_send(text,jsonb),public.ikigai_arena_poll(text,bigint) to authenticated;
