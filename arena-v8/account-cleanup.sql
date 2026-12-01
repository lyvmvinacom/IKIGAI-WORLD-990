-- Temporary arena sessions must not prevent the existing account-removal workflow.
alter table ikigai_arena_private.rooms drop constraint rooms_host_id_fkey, drop constraint rooms_guest_id_fkey;
alter table ikigai_arena_private.rooms add constraint rooms_host_id_fkey foreign key(host_id) references public.ikigai_world_profiles(user_id) on delete cascade;
alter table ikigai_arena_private.rooms add constraint rooms_guest_id_fkey foreign key(guest_id) references public.ikigai_world_profiles(user_id) on delete cascade;
