-- Recurring schedule, evaluated on the server in Vietnam time.
create function ikigai_arena_private.window_at(p_at timestamptz) returns jsonb
language plpgsql stable set search_path='' as $$
declare local_at timestamp:=p_at at time zone 'Asia/Ho_Chi_Minh';
 d date:=local_at::date; t time:=local_at::time; weekday integer:=extract(isodow from local_at);
 is_open boolean; closes timestamp; opens timestamp;
begin
 is_open:=weekday=7 or t<time '07:00' or (t>=time '17:00' and t<time '19:00') or t>=time '22:00';
 if is_open then
  if weekday=7 then closes:=(d+1)+time '07:00';
  elsif t<time '07:00' then closes:=d+time '07:00';
  elsif t<time '19:00' then closes:=d+time '19:00';
  elsif weekday=6 then closes:=(d+2)+time '07:00';
  else closes:=(d+1)+time '07:00';end if;
 else
  opens:=d+case when t<time '17:00' then time '17:00' else time '22:00' end;
 end if;
 return jsonb_build_object('schedule_open',is_open,'server_now',p_at,
  'closes_at',closes at time zone 'Asia/Ho_Chi_Minh',
  'next_open_at',opens at time zone 'Asia/Ho_Chi_Minh','timezone','Asia/Ho_Chi_Minh');
end $$;
revoke all on function ikigai_arena_private.window_at(timestamptz) from public,anon,authenticated;

create function ikigai_arena_private.access() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); a jsonb; w jsonb; teacher boolean;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'AUTH_REQUIRED';end if;
 a:=private.ikigai_account_status();
 if not coalesce((a->>'allowed')::boolean,false) then raise exception 'ACCOUNT_NOT_APPROVED';end if;
 if not exists(select 1 from public.ikigai_world_profiles where user_id=u) then raise exception 'PROFILE_REQUIRED';end if;
 teacher:=coalesce((a->>'teacher')::boolean,false);
 w:=ikigai_arena_private.window_at(clock_timestamp());
 return w||jsonb_build_object('teacher',teacher,'allowed',teacher or (w->>'schedule_open')::boolean,
  'closes_at',case when teacher then null::jsonb else w->'closes_at' end);
end $$;
revoke all on function ikigai_arena_private.access() from public,anon,authenticated;
grant execute on function ikigai_arena_private.access() to authenticated;
create function public.ikigai_arena_access() returns jsonb
language sql security invoker set search_path='' as $$ select ikigai_arena_private.access() $$;
revoke all on function public.ikigai_arena_access() from public,anon;
grant execute on function public.ikigai_arena_access() to authenticated;

-- Every live arena RPC already passes through this guard, including context,
-- room creation/join, answers, chat and polling. No caller-supplied clock exists.
create or replace function ikigai_arena_private.member() returns uuid
language plpgsql security definer set search_path='' as $$
declare a jsonb:=ikigai_arena_private.access();
begin
 if not (a->>'allowed')::boolean then raise exception 'ARENA_CLOSED' using detail=a::text;end if;
 return auth.uid();
end $$;
