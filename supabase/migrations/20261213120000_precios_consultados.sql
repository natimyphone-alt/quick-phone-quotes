-- =====================================================================
-- MyPhone Hub · PRECIOS CONSULTADOS
--   - Base con todos los precios que ya se respondieron (el más nuevo de cada
--     marca + modelo + repuesto). La ven todos los locales.
--   - Vigente hasta 15 días. Después: "Confirmar precio" → le llega a Nati
--     como pedido nuevo, mostrando el precio anterior y un botón "Sigue igual".
--
-- Pegar completo en Supabase → SQL Editor → Run. Se puede correr más de una vez.
-- =====================================================================
alter table public.pedidos_precio add column if not exists confirma_id bigint references public.pedidos_precio(id) on delete set null;

-- La base: el último precio respondido de cada marca + modelo + repuesto
create or replace function public.precio_base()
returns table (id bigint, marca text, modelo text, repuesto text, opciones jsonb, comentario text,
               respondido_at timestamptz, dias int, vigente boolean, confirmando boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(reclamos_rol(), '') in ('', 'tecnico') then raise exception 'Sin acceso'; end if;
  return query
    select u.id, trim(u.marca), trim(u.modelo), trim(u.repuesto), u.opciones, u.comentario, u.respondido_at,
           (current_date - (u.respondido_at at time zone 'America/Argentina/Buenos_Aires')::date)::int,
           u.respondido_at > now() - interval '15 days',
           -- ya hay un pedido para confirmar este precio, sin responder
           exists (select 1 from pedidos_precio c
                    where c.respondido_at is null
                      and lower(trim(c.marca)) = lower(trim(u.marca))
                      and lower(trim(c.modelo)) = lower(trim(u.modelo))
                      and lower(trim(c.repuesto)) = lower(trim(u.repuesto)))
    from (
      select distinct on (lower(trim(p.marca)), lower(trim(p.modelo)), lower(trim(p.repuesto))) p.*
      from pedidos_precio p
      where p.respondido_at is not null
        and coalesce(jsonb_array_length(p.opciones), 0) > 0
      order by lower(trim(p.marca)), lower(trim(p.modelo)), lower(trim(p.repuesto)), p.respondido_at desc
    ) u
    order by u.respondido_at desc
    limit 1000;
end $$;

-- "Confirmar precio": pide de nuevo el mismo repuesto, recordando el precio anterior
create or replace function public.precio_confirmar(p_id bigint, p_pedido_por text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  a pedidos_precio;
  suc bigint := nullif(reclamos_mi_sucursal(), '')::bigint;
  nuevo bigint;
  local text;
  quien text := coalesce(nullif(trim(coalesce(p_pedido_por, '')), ''), reclamos_nombre());
begin
  if coalesce(reclamos_rol(), '') in ('', 'tecnico') then raise exception 'Sin acceso'; end if;
  select * into a from pedidos_precio where id = p_id and respondido_at is not null;
  if a.id is null then raise exception 'No encontré ese precio'; end if;
  if exists (select 1 from pedidos_precio c
              where c.respondido_at is null
                and lower(trim(c.marca)) = lower(trim(a.marca))
                and lower(trim(c.modelo)) = lower(trim(a.modelo))
                and lower(trim(c.repuesto)) = lower(trim(a.repuesto))) then
    raise exception 'Ya se pidió confirmar este precio: esperá la respuesta';
  end if;
  insert into pedidos_precio (sucursal_id, marca, modelo, repuesto, pedido_por, confirma_id)
  values (suc, a.marca, a.modelo, a.repuesto, quien, a.id)
  returning id into nuevo;
  local := coalesce((select nombre from sucursales where id = suc), reclamos_nombre(), '-');
  perform hub_notificar(precio_destino(), 'Confirmar precio · ' || local,
    a.marca || ' ' || a.modelo || ' · ' || a.repuesto, '/app/illia');
  return nuevo;
end $$;

-- La lista de pedidos ahora trae el precio anterior cuando es una confirmación
drop function if exists public.precio_lista();
create or replace function public.precio_lista()
returns table (id bigint, sucursal_id bigint, local text, marca text, modelo text, repuesto text, pedido_por text,
               created_at timestamptz, opciones jsonb, comentario text, respondido_at timestamptz, respondido_por text,
               minutos numeric, orden_numero text, anterior_opciones jsonb, anterior_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  gestor boolean := reclamos_puede_gestionar();
  suc bigint := nullif(reclamos_mi_sucursal(), '')::bigint;
begin
  if coalesce(reclamos_rol(), '') in ('', 'tecnico') then raise exception 'Sin acceso'; end if;
  return query
    select p.id, p.sucursal_id, s.nombre::text, p.marca, p.modelo, p.repuesto, p.pedido_por,
           p.created_at, p.opciones, p.comentario, p.respondido_at, p.respondido_por,
           precio_minutos_habiles(p.created_at, coalesce(p.respondido_at, now())), p.orden_numero,
           a.opciones, a.respondido_at
    from pedidos_precio p
    left join sucursales s on s.id = p.sucursal_id
    left join pedidos_precio a on a.id = p.confirma_id
    where gestor or p.sucursal_id = suc
    order by (p.respondido_at is null) desc, p.created_at desc
    limit 150;
end $$;

revoke execute on function public.precio_base(), public.precio_confirmar(bigint, text), public.precio_lista() from public, anon;
grant execute on function public.precio_base(), public.precio_confirmar(bigint, text), public.precio_lista() to authenticated;
