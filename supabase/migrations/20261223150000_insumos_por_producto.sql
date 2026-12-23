-- =====================================================================
-- MyPhone Hub · INSUMOS: MARCAR ENVIADO PRODUCTO POR PRODUCTO
--   Cada producto del pedido se marca como enviado por separado (queda quién
--   y cuándo). Limpieza la marca administración; librería, bolsas y otros,
--   Depósito o administración. Cuando está todo un grupo, le avisa al local;
--   cuando está todo el pedido, queda "Enviado".
--
-- Pegar completo en Supabase → SQL Editor → Run. Se puede correr más de una vez.
-- =====================================================================
alter table public.pedidos_insumos add column if not exists items_enviados jsonb not null default '{}'::jsonb;

-- ¿Este producto es de limpieza? (acepta "Lavandina x2")
create or replace function public.insumos_es_limpieza(t text)
returns boolean language sql immutable as $$
  select regexp_replace(coalesce(t, ''), ' x[0-9]+$', '') in (
    'Lavandina', 'Líquido de pisos', 'Bolsas de basura', 'Insecticida', 'Bobina de papel', 'Perfume',
    'Mopa', 'Franela', 'Rejilla', 'Jabón de mano', 'Alcohol en gel', 'Alcohol líquido')
$$;

-- Recalcula los grupos y el estado del pedido según los productos marcados
create or replace function public.insumos_recalcular(p_id bigint, p_quien text)
returns void language plpgsql security definer set search_path = public as $$
declare
  p pedidos_insumos;
  limp_ok boolean;
  lib_ok boolean;
begin
  select * into p from pedidos_insumos where id = p_id;
  limp_ok := not exists (select 1 from unnest(p.items) i where insumos_es_limpieza(i) and not (p.items_enviados ? i));
  lib_ok := not exists (select 1 from unnest(p.items) i where not insumos_es_limpieza(i) and not (p.items_enviados ? i))
            and (coalesce(trim(p.otros), '') = '' or p.items_enviados ? '__otros');

  -- Limpieza completa
  if coalesce(p.tiene_limpieza, false) and limp_ok and p.limpieza_enviada_at is null then
    update pedidos_insumos set limpieza_enviada_at = now(), limpieza_enviada_por = p_quien where id = p_id;
    -- Si todavía falta la librería, se avisa ahora; si no, avisa el "Enviado" del pedido completo
    if coalesce(p.tiene_libreria, false) and not lib_ok then
      perform hub_notificar('local:' || p.sucursal_id, 'Limpieza enviada', 'Ya salieron los productos de limpieza que pidieron', '/app/insumos');
    end if;
  elsif not limp_ok and p.limpieza_enviada_at is not null then
    update pedidos_insumos set limpieza_enviada_at = null, limpieza_enviada_por = null where id = p_id;
  end if;

  -- Librería, bolsas y otros completos
  if coalesce(p.tiene_libreria, false) and lib_ok and p.libreria_enviada_at is null then
    update pedidos_insumos set libreria_enviada_at = now(), libreria_enviada_por = p_quien where id = p_id;
    if coalesce(p.tiene_limpieza, false) and not limp_ok then
      perform hub_notificar('local:' || p.sucursal_id, 'Librería enviada', 'Depósito envió la librería que pidieron', '/app/insumos');
    end if;
  elsif not lib_ok and p.libreria_enviada_at is not null then
    update pedidos_insumos set libreria_enviada_at = null, libreria_enviada_por = null where id = p_id;
  end if;

  -- Todo enviado: el pedido queda "Enviado" (el trigger le avisa al local)
  if limp_ok and lib_ok and p.estado <> 'enviado' then
    update pedidos_insumos set estado = 'enviado', enviado_por = p_quien, enviado_at = now() where id = p_id;
  end if;
end $$;
revoke execute on function public.insumos_recalcular(bigint, text) from public, anon, authenticated;

-- Marcar (o desmarcar) un producto. Para "Otros" se usa p_item = '__otros'.
create or replace function public.insumos_marcar_item(p_id bigint, p_item text, p_enviado boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare
  p pedidos_insumos;
  r text := coalesce(reclamos_rol(), '');
  quien text := reclamos_nombre();
begin
  select * into p from pedidos_insumos where id = p_id;
  if p.id is null then raise exception 'No existe el pedido'; end if;
  if p.estado = 'enviado' then raise exception 'Ese pedido ya está enviado completo'; end if;
  if p_item = '__otros' then
    if coalesce(trim(p.otros), '') = '' then raise exception 'Ese pedido no tiene "Otros"'; end if;
  elsif not (p_item = any(p.items)) then
    raise exception 'Ese producto no está en el pedido';
  end if;
  if insumos_es_limpieza(p_item) and r <> 'administrador' then raise exception 'La limpieza la marca administración'; end if;
  if not insumos_es_limpieza(p_item) and r not in ('deposito', 'administrador') then raise exception 'Solo Depósito o un administrador'; end if;

  if p_enviado then
    update pedidos_insumos
       set items_enviados = items_enviados || jsonb_build_object(p_item, jsonb_build_object('por', quien, 'at', now()))
     where id = p_id;
  else
    update pedidos_insumos set items_enviados = items_enviados - p_item where id = p_id;
  end if;
  perform insumos_recalcular(p_id, quien);
end $$;
revoke execute on function public.insumos_marcar_item(bigint, text, boolean) from public, anon;
grant execute on function public.insumos_marcar_item(bigint, text, boolean) to authenticated;

-- "Todo enviado" de un grupo: marca todos sus productos de una vez
create or replace function public.insumos_marcar_grupo(p_id bigint, p_grupo text)
returns void language plpgsql security definer set search_path = public as $$
declare
  p pedidos_insumos;
  r text := coalesce(reclamos_rol(), '');
  quien text := reclamos_nombre();
  marca jsonb := jsonb_build_object('por', reclamos_nombre(), 'at', now());
  nuevos jsonb := '{}'::jsonb;
  i text;
begin
  if p_grupo not in ('limpieza', 'libreria') then raise exception 'Grupo no válido'; end if;
  if p_grupo = 'limpieza' and r <> 'administrador' then raise exception 'La limpieza la marca administración'; end if;
  if p_grupo = 'libreria' and r not in ('deposito', 'administrador') then raise exception 'Solo Depósito o un administrador'; end if;
  select * into p from pedidos_insumos where id = p_id;
  if p.id is null then raise exception 'No existe el pedido'; end if;
  if p.estado = 'enviado' then raise exception 'Ese pedido ya estaba enviado'; end if;
  foreach i in array coalesce(p.items, '{}') loop
    if (p_grupo = 'limpieza') = insumos_es_limpieza(i) and not (p.items_enviados ? i) then
      nuevos := nuevos || jsonb_build_object(i, marca);
    end if;
  end loop;
  if p_grupo = 'libreria' and coalesce(trim(p.otros), '') <> '' and not (p.items_enviados ? '__otros') then
    nuevos := nuevos || jsonb_build_object('__otros', marca);
  end if;
  update pedidos_insumos set items_enviados = items_enviados || nuevos where id = p_id;
  perform insumos_recalcular(p_id, quien);
end $$;

-- Lo que ya estaba marcado por grupo queda marcado producto por producto
update public.pedidos_insumos p
   set items_enviados = p.items_enviados || coalesce((
         select jsonb_object_agg(i, jsonb_build_object('por', p.limpieza_enviada_por, 'at', p.limpieza_enviada_at))
           from unnest(p.items) i where insumos_es_limpieza(i)), '{}'::jsonb)
 where p.limpieza_enviada_at is not null;
update public.pedidos_insumos p
   set items_enviados = p.items_enviados || coalesce((
         select jsonb_object_agg(i, jsonb_build_object('por', p.libreria_enviada_por, 'at', p.libreria_enviada_at))
           from unnest(p.items) i where not insumos_es_limpieza(i)), '{}'::jsonb)
       || case when coalesce(trim(p.otros), '') <> ''
               then jsonb_build_object('__otros', jsonb_build_object('por', p.libreria_enviada_por, 'at', p.libreria_enviada_at))
               else '{}'::jsonb end
 where p.libreria_enviada_at is not null;

notify pgrst, 'reload schema';
