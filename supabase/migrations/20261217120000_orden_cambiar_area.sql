-- =====================================================================
-- MyPhone Hub · CAMBIAR EL ÁREA DE UNA ORDEN (solo Nati)
--   Si cargaron HARD en vez de SOFT (o al revés), Nati la cambia desde la
--   orden y le llega al técnico que corresponde como orden nueva.
--   Solo para órdenes que siguen en taller.
--
-- Pegar completo en Supabase → SQL Editor → Run. Se puede correr más de una vez.
-- =====================================================================
create or replace function public.orden_cambiar_area(p_id bigint, p_area text)
returns void language plpgsql security definer set search_path = public as $$
declare
  o ordenes;
  quien text := coalesce(reclamos_nombre(), 'Nati');
  nombres jsonb := '{"hard":"HARD","soft":"SOFT","pc":"PC","iphone":"IPHONE"}';
begin
  -- Solo Nati (desde el SQL Editor de Supabase también se puede)
  if auth.uid() is not null and lower(coalesce(auth.jwt() ->> 'email', '')) <> 'natimyphone@gmail.com' then
    raise exception 'Solo Nati puede cambiar el área';
  end if;
  if p_area not in ('hard', 'soft', 'pc', 'iphone') then raise exception 'Área no válida'; end if;
  select * into o from ordenes where id = p_id;
  if o.id is null then raise exception 'No existe la orden'; end if;
  if o.estado <> 'en_taller' then raise exception 'Solo se puede cambiar mientras la orden está en taller'; end if;
  if o.area = p_area then return; end if;
  if exists (select 1 from tecnico_liquidacion_items where orden_id = p_id) then
    raise exception 'Esta orden ya está en una liquidación';
  end if;

  perform set_config('ordenes.desde_funcion', 'si', true);
  -- Primero se "suelta" del taller anterior y después entra al nuevo como orden nueva (así le llega el aviso)
  update ordenes set tecnico_estado = null where id = p_id;
  update ordenes
     set area = p_area,
         tecnico_estado = 'ingresado',
         tecnico_asignada_at = now(),
         tecnico_actualizado_at = now(),
         tecnico_terminado_at = null
   where id = p_id;
  perform set_config('ordenes.desde_funcion', '', true);
  delete from ordenes_alertas where orden_id = p_id;

  insert into ordenes_eventos (orden_id, autor, texto)
  values (p_id, quien, 'Área cambiada: ' || coalesce(nombres ->> o.area, 'sin área') || ' → ' || (nombres ->> p_area));
end $$;
revoke execute on function public.orden_cambiar_area(bigint, text) from public, anon;
grant execute on function public.orden_cambiar_area(bigint, text) to authenticated;
