-- Estado de la actualización automática de precios (FV Mayorista y Patagonia Cell).
-- Cada vez que corre la actualización, el script deja anotado cómo le fue.
-- Si falla, a Nati le aparece un cartel rojo en Inicio hasta que toque "Entendido".
-- En Presupuestos los admins ven cuándo fue la última actualización.

create table if not exists public.precios_sync (
  id bigserial primary key,
  proveedor text not null check (proveedor in ('FV Mayorista', 'Patagonia Cell')),
  ok boolean not null,
  nuevos int not null default 0,
  actualizados int not null default 0,
  errores int not null default 0,
  detalle text,
  created_at timestamptz not null default now(),
  visto_at timestamptz
);
create index if not exists precios_sync_prov_idx on public.precios_sync (proveedor, created_at desc);
alter table public.precios_sync enable row level security;
-- Sin políticas: solo se usa a través de las funciones de abajo.

-- La llama el script de actualización (con la clave pública)
create or replace function public.precios_sync_registrar(
  p_proveedor text, p_ok boolean, p_nuevos int default 0, p_actualizados int default 0,
  p_errores int default 0, p_detalle text default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_proveedor not in ('FV Mayorista', 'Patagonia Cell') then
    raise exception 'Proveedor desconocido';
  end if;
  -- freno por si alguien la llama de más
  if (select count(*) from precios_sync where created_at > now() - interval '1 hour') >= 20 then
    return;
  end if;
  insert into precios_sync (proveedor, ok, nuevos, actualizados, errores, detalle)
  values (p_proveedor, coalesce(p_ok, false),
          greatest(coalesce(p_nuevos, 0), 0), greatest(coalesce(p_actualizados, 0), 0),
          greatest(coalesce(p_errores, 0), 0), left(p_detalle, 300));
  delete from precios_sync where created_at < now() - interval '90 days';
end $$;
revoke all on function public.precios_sync_registrar(text, boolean, int, int, int, text) from public;
grant execute on function public.precios_sync_registrar(text, boolean, int, int, int, text) to anon, authenticated;

-- Estado para el Hub (solo admins)
create or replace function public.precios_sync_estado()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  res jsonb := '[]'::jsonb;
  p text;
  u precios_sync;
  ultimo_ok timestamptz;
begin
  if reclamos_rol() is distinct from 'administrador' then
    return null;
  end if;
  foreach p in array array['FV Mayorista', 'Patagonia Cell'] loop
    select * into u from precios_sync where proveedor = p order by created_at desc limit 1;
    select max(created_at) into ultimo_ok from precios_sync where proveedor = p and ok;
    res := res || jsonb_build_array(jsonb_build_object(
      'proveedor', p,
      'id', u.id,
      'ok', u.ok,
      'fecha', u.created_at,
      'nuevos', u.nuevos,
      'actualizados', u.actualizados,
      'errores', u.errores,
      'detalle', u.detalle,
      'visto', u.visto_at is not null,
      'ultimo_ok', ultimo_ok
    ));
  end loop;
  return jsonb_build_object(
    'para_mi', lower(coalesce(auth.jwt() ->> 'email', '')) = 'natimyphone@gmail.com',
    'proveedores', res
  );
end $$;
revoke all on function public.precios_sync_estado() from public, anon;
grant execute on function public.precios_sync_estado() to authenticated;

-- "Entendido" en el cartel de Inicio
create or replace function public.precios_sync_visto(p_ids bigint[])
returns void
language plpgsql security definer set search_path = public as $$
begin
  if lower(coalesce(auth.jwt() ->> 'email', '')) <> 'natimyphone@gmail.com' then
    raise exception 'No autorizado';
  end if;
  update precios_sync set visto_at = now() where id = any(p_ids) and visto_at is null;
end $$;
revoke all on function public.precios_sync_visto(bigint[]) from public, anon;
grant execute on function public.precios_sync_visto(bigint[]) to authenticated;
