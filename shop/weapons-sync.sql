-- Weapons are account-owned; NULL equipment means the free built-in AK47.
alter table ikigai_shop_private.catalog drop constraint catalog_kind_check;
alter table ikigai_shop_private.catalog add constraint catalog_kind_check check(kind in ('character','pet','weapon'));
insert into ikigai_shop_private.catalog(id,kind,name,price,rarity,published) values
 ('WPN002','weapon','Lu gạch',3000,'R',false),
 ('WPN003','weapon','Pháo',5000,'SR',false),
 ('WPN004','weapon','Rìu chiến',8000,'SSR',false),
 ('WPN005','weapon','Boomerang',12000,'UR',false)
on conflict(id) do update set name=excluded.name,price=excluded.price,rarity=excluded.rarity;
alter table public.ikigai_world_cosmetics add column if not exists weapon_id text;
alter table public.ikigai_world_cosmetics add constraint ikigai_cosmetic_weapon_kind
 check(weapon_id is null or weapon_id in ('WPN002','WPN003','WPN004','WPN005'));
alter table public.ikigai_world_cosmetics add constraint ikigai_cosmetic_weapon_owned
 foreign key(user_id,weapon_id) references ikigai_shop_private.inventory(user_id,item_id);
CREATE OR REPLACE FUNCTION ikigai_shop_private.equip(p_kind text, p_item text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid();
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'AUTH_REQUIRED'; end if;
 if not exists(select 1 from ikigai_shop_private.settings where id and enabled) then raise exception 'SHOP_DISABLED'; end if;
 if p_kind is null or p_kind not in ('character','pet','weapon') then raise exception 'INVALID_KIND'; end if;
 perform 1 from public.ikigai_world_profiles where user_id=u and role='student' for update;
 if not found or auth.jwt()->'app_metadata'->>'role'='teacher' then raise exception 'STUDENT_REQUIRED'; end if;
 if p_kind='weapon' and p_item='WPN001' then p_item:=null; end if;
 if p_item is null then delete from ikigai_shop_private.equipment where user_id=u and kind=p_kind;
 else
 if not exists(select 1 from ikigai_shop_private.inventory i join ikigai_shop_private.catalog c on c.id=i.item_id where i.user_id=u and i.item_id=p_item and c.kind=p_kind) then raise exception 'NOT_OWNED'; end if;
 insert into ikigai_shop_private.equipment values(u,p_kind,p_item) on conflict(user_id,kind) do update set item_id=excluded.item_id;
 end if;
 insert into public.ikigai_world_cosmetics(user_id,character_id,pet_id,weapon_id,updated_at)
 values(u,(select item_id from ikigai_shop_private.equipment where user_id=u and kind='character'),(select item_id from ikigai_shop_private.equipment where user_id=u and kind='pet'),(select item_id from ikigai_shop_private.equipment where user_id=u and kind='weapon'),now())
 on conflict(user_id) do update set character_id=excluded.character_id,pet_id=excluded.pet_id,weapon_id=excluded.weapon_id,updated_at=excluded.updated_at;
 return jsonb_build_object('kind',p_kind,'item_id',p_item);
end $function$

