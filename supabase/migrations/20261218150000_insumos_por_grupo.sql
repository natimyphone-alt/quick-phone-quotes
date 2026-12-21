-- =====================================================================
-- MyPhone Hub · INSUMOS: LIMPIEZA Y LIBRERÍA POR SEPARADO
--   - Limpieza: Nati arma un solo WhatsApp al proveedor con todos los locales
--     (queda "pedida al proveedor") y después marca "Limpieza enviada".
--   - Librería, bolsas y otros: los marca Depósito ("Librería enviada").
--   - Cuando está todo enviado, el pedido queda "Enviado" y le avisa al local.
--
-- Pegar completo en Supabase → SQL Editor → Run. Se puede correr más de una vez.
-- =====================================================================
alter table public.pedidos_insumos
  add column if not exists tiene_limpieza boolean,
  add column if not exists tiene_libreria boolean,
  add column if not exists limpieza_pedida_at timestamptz,
  add column if not exists limpieza_pedida_por text,
  add column if not exists limpieza_enviada_at timestamptz,
  add column if not exists limpieza_enviada_por text,
  add column if not exists libreria_enviada_at timestamptz,
  add column if not exists libreria_enviada_por text;

-- Marcar un grupo como enviado: 'limpieza' (administración) o 'libreria' (Depósito o administración)
create or replace function public.insumos_marcar_grupo(p_id bigint, p_grupo text)
returns void language plpgsql security definer set search_path = public as $$
declare
  p pedidos_insumos;
  r text := coalesce(reclamos_rol(), '');
  quien text := reclamos_nombre();
begin
  if p_grupo not in ('limpieza', 'libreria') then raise exception 'Grupo no válido'; end if;
  if p_grupo = 'limpieza' and r <> 'administrador' then raise exception 'La limpieza la marca administración'; end if;
  if p_grupo = 'libreria' and r not in ('deposito', 'administrador') then raise exception 'Solo Depósito o un administrador'; end if;
  select * into p from pedidos_insumos where id = p_id;
  if p.id is null then raise exception 'No existe el pedido'; end if;
  if p.estado = 'enviado' then raise exception 'Ese pedido ya estaba enviado'; end if;

  if p_grupo = 'limpieza' then
    update pedidos_insumos set limpieza_enviada_at = now(), limpieza_enviada_por = quien where id = p_id;
  else
    update pedidos_insumos set libreria_enviada_at = now(), libreria_enviada_por = quien where id = p_id;
  end if;
  select * into p from pedidos_insumos where id = p_id;

  if (not coalesce(p.tiene_limpieza, false) or p.limpieza_enviada_at is not null)
     and (not coalesce(p.tiene_libreria, false) or p.libreria_enviada_at is not null) then
    -- Todo enviado: el pedido queda "Enviado" (el aviso al local lo manda el trigger)
    update pedidos_insumos set estado = 'enviado', enviado_por = quien, enviado_at = now() where id = p_id;
  else
    perform hub_notificar('local:' || p.sucursal_id,
      case p_grupo when 'limpieza' then 'Limpieza enviada' else 'Librería enviada' end,
      case p_grupo when 'limpieza' then 'Ya salieron los productos de limpieza que pidieron'
                   else 'Depósito envió la librería que pidieron' end,
      '/app/insumos');
  end if;
end $$;
revoke execute on function public.insumos_marcar_grupo(bigint, text) from public, anon;
grant execute on function public.insumos_marcar_grupo(bigint, text) to authenticated;

-- Después de mandar el WhatsApp al proveedor: la limpieza de esos pedidos queda "pedida"
create or replace function public.insumos_limpieza_pedida(p_ids bigint[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(reclamos_rol(), '') <> 'administrador' then raise exception 'Solo administración'; end if;
  update pedidos_insumos set limpieza_pedida_at = now(), limpieza_pedida_por = reclamos_nombre()
   where id = any(p_ids) and limpieza_pedida_at is null;
end $$;
revoke execute on function public.insumos_limpieza_pedida(bigint[]) from public, anon;
grant execute on function public.insumos_limpieza_pedida(bigint[]) to authenticated;

-- El aviso de "enviado" ya no dice solo "Depósito"
create or replace function public.notif_insumos()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  local text := coalesce((select nombre from sucursales where id = new.sucursal_id), '-');
  detalle text := array_to_string(new.items, ', ') || coalesce(' · Otros: ' || nullif(new.otros, ''), '');
begin
  if tg_op = 'INSERT' then
    perform hub_notificar('admins', 'Pedido de insumos · ' || local, detalle, '/app/insumos');
    -- A Depósito solo le avisa si hay librería, bolsas u otros
    if deposito_id() is not null and deposito_id() <> new.sucursal_id and coalesce(new.tiene_libreria, true) then
      perform hub_notificar('local:' || deposito_id(), 'Pedido de insumos · ' || local, detalle, '/app/insumos');
    end if;
  elsif new.estado = 'pedido' and old.estado <> 'pedido' then
    perform hub_notificar('local:' || new.sucursal_id, 'Insumos pedidos',
      'Ya se pidieron los insumos que solicitó el local ' || local, '/app/insumos');
  elsif new.estado = 'enviado' and old.estado <> 'enviado' then
    perform hub_notificar('local:' || new.sucursal_id, 'Insumos enviados',
      'Ya se enviaron todos los insumos que pidió el local ' || local, '/app/insumos');
  end if;
  return new;
end $$;

notify pgrst, 'reload schema';
