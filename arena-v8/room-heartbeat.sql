alter table ikigai_arena_private.rooms add column host_seen timestamptz not null default clock_timestamp();
alter table ikigai_arena_private.rooms add column guest_seen timestamptz;
create or replace function ikigai_arena_private.poll(p_room text,p_after bigint default 0) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=ikigai_arena_private.member();r ikigai_arena_private.rooms%rowtype;
begin
 update ikigai_arena_private.rooms
 set host_seen=case when host_id=u then clock_timestamp() else host_seen end,
 guest_seen=case when guest_id=u then clock_timestamp() else guest_seen end
 where code=p_room and (host_id=u or guest_id=u) returning * into r;
 if not found or r.created_at<now()-interval '1 hour' then raise exception 'ROOM_NOT_FOUND';end if;
 if r.guest_id is not null and not r.closed and
 ((u=r.host_id and coalesce(r.guest_seen,r.created_at)<clock_timestamp()-interval '45 seconds') or
 (u=r.guest_id and r.host_seen<clock_timestamp()-interval '45 seconds')) then
  update ikigai_arena_private.rooms set closed=true where code=p_room;r.closed:=true;
 end if;
 return jsonb_build_object('closed',r.closed,'events',coalesce((select jsonb_agg(jsonb_build_object('seq',e.seq,'data',e.payload) order by e.seq)
 from (select seq,payload from ikigai_arena_private.events where room=p_room and receiver=u and seq>greatest(0,p_after) order by seq limit 100)e),'[]'::jsonb));
end $$;

create or replace function ikigai_arena_private.join_room(p_room text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=ikigai_arena_private.member();r ikigai_arena_private.rooms%rowtype;
begin
 select * into r from ikigai_arena_private.rooms where code=p_room for update;
 if not found or r.closed or r.created_at<now()-interval '1 hour' then raise exception 'ROOM_NOT_FOUND';end if;
 if r.host_id=u then raise exception 'CANNOT_JOIN_SELF';end if;
 if r.guest_id is not null and r.guest_id<>u then raise exception 'ROOM_FULL';end if;
 update ikigai_arena_private.rooms set guest_id=u,guest_seen=clock_timestamp() where code=p_room;
 return jsonb_build_object('room',p_room,'appearances',jsonb_build_array(ikigai_arena_private.look(r.host_id),ikigai_arena_private.look(u)));
end $$;