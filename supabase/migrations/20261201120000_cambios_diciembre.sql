-- =================================================================
-- Cambios de diciembre (01/12)
--   1. Notas de crédito: todas quedan autorizadas al cargarlas.
--   2. Pendientes: "¿Se probó antes de vender?" y checklist del estado
--      del equipo al ingreso en los reingresos.
--   3. Repuestos: recorrido A pedir → Pedido → En camino al taller → Llegó al taller.
--   4. Técnico: Ingresado / Esperando repuesto / Terminado, con diagnóstico,
--      botones Terminado y Sin solución, y "Llegó el repuesto".
--   5. Pedidos de insumos.
--   6. Notificaciones de la app (celular y compu).
-- Se puede correr más de una vez.
-- =================================================================

-- 1. Notas de crédito: siempre autorizadas ---------------------------
create or replace function public.nc_al_crear()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  autorizo text;
begin
  new.numero := 'NC-' || lpad(nextval('notas_credito_numero_seq')::text, 4, '0');
  new.cargada_por := coalesce(nullif(trim(new.cargada_por), ''), reclamos_nombre());
  new.usada_at := null; new.usada_por := null; new.usada_sucursal_id := null; new.usada_reclamo_id := null;
  if new.es_vieja then new.reclamo_id := null; end if;
  if new.reclamo_id is not null then
    select nota_credito_autorizada_por into autorizo from reclamos where id = new.reclamo_id;
  end if;
  new.estado := 'autorizada';
  new.autorizada_por := coalesce(autorizo, 'Automática');
  new.autorizada_at := now();
  return new;
end $$;

update public.notas_credito
   set estado = 'autorizada', autorizada_por = coalesce(autorizada_por, 'Automática'), autorizada_at = coalesce(autorizada_at, now())
 where estado = 'pendiente';

-- 2. Pendientes ------------------------------------------------------
alter table public.reclamos add column if not exists prod_probado_venta   boolean;
alter table public.reclamos add column if not exists rep_estado_checklist jsonb;

-- 3. Repuestos: nuevo paso "en camino al taller" ----------------------
alter table public.ordenes add column if not exists repuesto_en_camino_at timestamptz;
alter table public.ordenes add column if not exists diagnostico_at        timestamptz;
alter table public.ordenes add column if not exists aviso_cliente_at      timestamptz;
alter table public.ordenes drop constraint if exists ordenes_repuesto_estado_check;
alter table public.ordenes add constraint ordenes_repuesto_estado_check
  check (repuesto_estado in ('a_pedir', 'pedido', 'en_camino', 'llego'));

create or replace function public.ordenes_al_actualizar()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  quien text := reclamos_nombre();
  gestor boolean := reclamos_puede_gestionar()
                    or coalesce(current_setting('ordenes.desde_funcion', true), '') = 'si';
begin
  -- Datos que no se cambian
  new.numero := old.numero;
  new.sucursal_id := old.sucursal_id;
  new.created_at := old.created_at;
  new.updated_at := now();
  new.tiene_clave := old.tiene_clave;

  -- Cliente confirmó la reparación
  if new.confirmada and not old.confirmada then
    new.confirmada_at := now();
    if coalesce(new.sena, 0) > 0 and coalesce(old.sena, 0) = 0 then new.sena_at := now(); end if;
    if coalesce(new.calidad, '') <> 'No lleva repuesto' and new.repuesto_estado is null then
      new.repuesto_estado := 'a_pedir';
    end if;
    insert into ordenes_eventos (orden_id, autor, texto)
    values (new.id, quien, 'El cliente confirmó la reparación' ||
            case when new.repuesto_estado = 'a_pedir' then ' · repuesto a pedir' else '' end);
  end if;

  -- El repuesto lo marcan como pedido / llegó solo administración o encargados
  if new.repuesto_estado is distinct from old.repuesto_estado then
    if not gestor and not (old.repuesto_estado is null and new.repuesto_estado = 'a_pedir') then
      raise exception 'Solo administración o un encargado puede cambiar el estado del repuesto';
    end if;
    if new.repuesto_estado = 'pedido' then new.repuesto_pedido_at := now(); end if;
    if new.repuesto_estado = 'en_camino' then new.repuesto_en_camino_at := now(); end if;
    if new.repuesto_estado = 'llego'  then new.repuesto_llego_at  := now(); end if;
    if new.repuesto_estado <> 'a_pedir' then
    insert into ordenes_eventos (orden_id, autor, texto)
    values (new.id, quien, 'Repuesto: ' || case new.repuesto_estado
              when 'a_pedir' then 'a pedir' when 'pedido' then 'pedido' ||
                coalesce(' a ' || nullif(new.repuesto_proveedor, ''), '')
              when 'en_camino' then 'en camino al taller'
              when 'llego' then 'llegó al taller' else '-' end);
    end if;
  end if;

  -- Cambios de solapa
  if new.estado is distinct from old.estado then
    if new.estado = 'terminada' then
      if new.resultado is null then raise exception 'Falta indicar si se reparó o quedó sin solución'; end if;
      new.terminada_at := now();
      new.terminada_por := coalesce(nullif(new.terminada_por, ''), quien);
      -- Si se reparó, el repuesto ya está: sale de la lista de repuestos a pedir
      if new.resultado = 'reparada' and new.repuesto_estado in ('a_pedir', 'pedido') then
        new.repuesto_estado := 'llego';
        new.repuesto_llego_at := now();
      end if;
    elsif new.estado = 'entregada' then
      if old.estado <> 'terminada' then raise exception 'Solo se entregan órdenes terminadas'; end if;
      if coalesce(array_length(new.fotos_salida, 1), 0) = 0 then raise exception 'Faltan las fotos de salida'; end if;
      if coalesce(new.retira_nombre, '') = '' then raise exception 'Falta quién retira'; end if;
      new.entregada_at := now();
      new.entregada_por := coalesce(nullif(new.entregada_por, ''), quien);
    elsif new.estado = 'en_taller' then
      new.terminada_at := null; new.resultado := null;
    end if;
    insert into ordenes_eventos (orden_id, autor, texto)
    values (new.id, coalesce(case when new.estado = 'entregada' then new.entregada_por
                                  when new.estado = 'terminada' then new.terminada_por end, quien),
            case new.estado
              when 'terminada' then 'Terminada: ' || case new.resultado when 'reparada' then 'reparada' else 'sin solución' end
              when 'entregada' then 'Entregada a ' || new.retira_nombre || coalesce(' (DNI ' || nullif(new.retira_dni, '') || ')', '')
              else 'Volvió a taller' end);
  end if;
  return new;
end $$;

-- 4. Técnico ---------------------------------------------------------
drop function if exists public.tecnico_mis_ordenes(boolean);
create or replace function public.tecnico_mis_ordenes()
returns table (
  id bigint, numero text, local text, equipo_tipo text, equipo_marca text, equipo_modelo text, equipo_serie text,
  falla text, ingreso_checklist jsonb, ingreso text, accesorios text, tipo_ingreso text, repuesto_desc text, calidad text,
  confirmada boolean, repuesto_estado text, tecnico_estado text, diagnostico text, pin text, patron text,
  tecnico_asignada_at timestamptz, tecnico_actualizado_at timestamptz
) language plpgsql security definer set search_path = public as $$
begin
  if not (reclamos_rol() = 'tecnico' or reclamos_puede_gestionar()) then
    raise exception 'Solo para el técnico';
  end if;
  return query
  select o.id, o.numero, s.nombre::text, o.equipo_tipo, o.equipo_marca, o.equipo_modelo, o.equipo_serie,
         o.falla, o.ingreso_checklist, o.ingreso_estado, o.accesorios, o.tipo_ingreso, o.repuesto_desc, o.calidad,
         o.confirmada, o.repuesto_estado, o.tecnico_estado, o.diagnostico, c.pin, c.patron,
         o.tecnico_asignada_at, o.tecnico_actualizado_at
    from ordenes o
    left join sucursales s on s.id = o.sucursal_id
    left join ordenes_clave c on c.orden_id = o.id
   where o.tecnico_estado is not null and o.estado = 'en_taller'
   order by o.tecnico_asignada_at;
end $$;

create or replace function public.tecnico_actualizar(p_id bigint, p_estado text, p_diagnostico text)
returns void language plpgsql security definer set search_path = public as $$
declare
  o record;
  quien text := reclamos_nombre();
  diag text := nullif(trim(coalesce(p_diagnostico, '')), '');
begin
  if not (reclamos_rol() = 'tecnico' or reclamos_puede_gestionar()) then
    raise exception 'Solo para el técnico';
  end if;
  if p_estado is not null and p_estado not in ('ingresado', 'terminado', 'sin_solucion') then
    raise exception 'Estado no válido';
  end if;
  select * into o from ordenes where id = p_id;
  if not found or o.tecnico_estado is null then raise exception 'Esta orden no está asignada al técnico'; end if;
  if o.estado <> 'en_taller' then raise exception 'La orden ya no está en taller'; end if;
  if p_estado in ('terminado', 'sin_solucion') and coalesce(diag, o.diagnostico) is null then
    raise exception 'Escribí el diagnóstico antes de terminar';
  end if;
  perform set_config('ordenes.desde_funcion', 'si', true);
  update ordenes
     set tecnico_estado = coalesce(p_estado, tecnico_estado),
         diagnostico = coalesce(diag, diagnostico),
         diagnostico_at = case when diag is distinct from o.diagnostico and diag is not null then now() else diagnostico_at end,
         tecnico_nombre = quien,
         tecnico_actualizado_at = now()
   where id = p_id;
  perform set_config('ordenes.desde_funcion', '', true);
  if p_estado is distinct from o.tecnico_estado and p_estado is not null then
    insert into ordenes_eventos (orden_id, autor, texto) values (p_id, quien, 'Técnico: ' || tecnico_estado_texto(p_estado));
  end if;
  if diag is not null and diag is distinct from o.diagnostico then
    insert into ordenes_eventos (orden_id, autor, texto) values (p_id, quien, 'Diagnóstico: ' || diag);
  end if;
end $$;

-- El técnico (o administración) confirma que el repuesto llegó al taller
create or replace function public.tecnico_repuesto_llego(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (reclamos_rol() = 'tecnico' or reclamos_puede_gestionar()) then
    raise exception 'Solo para el técnico';
  end if;
  perform set_config('ordenes.desde_funcion', 'si', true);
  update ordenes set repuesto_estado = 'llego' where id = p_id and repuesto_estado in ('a_pedir', 'pedido', 'en_camino');
  perform set_config('ordenes.desde_funcion', '', true);
end $$;

grant execute on function public.tecnico_mis_ordenes(), public.tecnico_actualizar(bigint, text, text),
                          public.tecnico_repuesto_llego(bigint) to authenticated;

-- 5. Pedidos de insumos ----------------------------------------------
create table if not exists public.pedidos_insumos (
  id          bigint generated by default as identity primary key,
  sucursal_id bigint not null,
  items       text[] not null default '{}',
  otros       text,
  pedido_por  text,
  estado      text not null default 'pendiente' check (estado in ('pendiente', 'pedido')),
  marcado_por text,
  marcado_at  timestamptz,
  created_at  timestamptz not null default now()
);
alter table public.pedidos_insumos enable row level security;
drop policy if exists insumos_ver    on public.pedidos_insumos;
drop policy if exists insumos_cargar on public.pedidos_insumos;
create policy insumos_ver on public.pedidos_insumos for select to authenticated
  using (public.reclamos_puede_gestionar() or sucursal_id::text = public.reclamos_mi_sucursal());
create policy insumos_cargar on public.pedidos_insumos for insert to authenticated
  with check (public.reclamos_puede_gestionar()
         or (public.reclamos_rol() not in ('', 'tecnico') and sucursal_id::text = public.reclamos_mi_sucursal()));
grant select, insert on public.pedidos_insumos to authenticated;

create or replace function public.insumos_marcar_pedido(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (reclamos_rol() = 'administrador') then
    raise exception 'Solo un administrador puede marcar los insumos como pedidos';
  end if;
  update pedidos_insumos set estado = 'pedido', marcado_por = reclamos_nombre(), marcado_at = now()
   where id = p_id and estado = 'pendiente';
end $$;
grant execute on function public.insumos_marcar_pedido(bigint) to authenticated;

-- 6. Notificaciones --------------------------------------------------
create extension if not exists pg_net;

-- Datos privados (clave interna y claves de notificación): sin acceso desde la app
create table if not exists public.config_privada (
  clave text primary key,
  valor text not null
);
alter table public.config_privada enable row level security;
revoke all on public.config_privada from anon, authenticated;
insert into public.config_privada (clave, valor)
values ('push_secreto', md5(random()::text || clock_timestamp()::text) || md5(random()::text))
on conflict (clave) do nothing;

-- Celulares y compus que activaron las notificaciones
create table if not exists public.push_suscripciones (
  id          bigint generated by default as identity primary key,
  user_id     uuid,
  email       text,
  rol         text,
  sucursal_id bigint,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.push_suscripciones enable row level security;
revoke all on public.push_suscripciones from anon, authenticated;

create or replace function public.push_guardar(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
declare
  u record;
begin
  select * into u from usuarios where lower(email) = lower(auth.jwt() ->> 'email') limit 1;
  insert into push_suscripciones (user_id, email, rol, sucursal_id, endpoint, p256dh, auth)
  values (auth.uid(), auth.jwt() ->> 'email', coalesce(u.rol, ''), u.sucursal_id, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, email = excluded.email, rol = excluded.rol, sucursal_id = excluded.sucursal_id,
        p256dh = excluded.p256dh, auth = excluded.auth, updated_at = now();
end $$;

create or replace function public.push_borrar(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from push_suscripciones where endpoint = p_endpoint
$$;
grant execute on function public.push_guardar(text, text, text), public.push_borrar(text) to authenticated;

-- Manda una notificación. destino: 'admins', 'tecnico' o 'local:<id del local>'
-- Si falla, no frena nada (solo deja un aviso en el registro).
create or replace function public.hub_notificar(p_destino text, p_titulo text, p_cuerpo text, p_url text default '/app')
returns void language plpgsql security definer set search_path = public as $$
declare
  s text;
begin
  select valor into s from config_privada where clave = 'push_secreto';
  perform net.http_post(
    url := 'https://tyezxomrupepysxjurfj.supabase.co/functions/v1/enviar-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hub-secreto', s),
    body := jsonb_build_object('destino', p_destino, 'titulo', p_titulo, 'cuerpo', coalesce(p_cuerpo, ''), 'url', p_url)
  );
exception when others then
  raise warning 'No se pudo enviar la notificación: %', sqlerrm;
end $$;
revoke execute on function public.hub_notificar(text, text, text, text) from public, anon, authenticated;

-- Cuándo se avisa
create or replace function public.notif_pendiente_nuevo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform hub_notificar('admins',
    'Pendiente nuevo · ' || coalesce((select nombre from sucursales where id = new.sucursal_id), '-'),
    new.numero || ' · ' || upper(coalesce(new.color, '')) || ' · ' || new.cliente_nombre || coalesce(' · ' || new.que_pasa, ''),
    '/app/reclamos');
  return new;
end $$;
drop trigger if exists zz_notif_pendiente_nuevo on public.reclamos;
create trigger zz_notif_pendiente_nuevo after insert on public.reclamos
  for each row execute function public.notif_pendiente_nuevo();

create or replace function public.notif_insumos()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  local text := coalesce((select nombre from sucursales where id = new.sucursal_id), '-');
begin
  if tg_op = 'INSERT' then
    perform hub_notificar('admins', 'Pedido de insumos · ' || local,
      array_to_string(new.items, ', ') || coalesce(' · Otros: ' || nullif(new.otros, ''), ''), '/app/insumos');
  elsif new.estado = 'pedido' and old.estado <> 'pedido' then
    perform hub_notificar('local:' || new.sucursal_id, 'Insumos pedidos',
      'Ya se pidieron los insumos que solicitó el local ' || local, '/app/insumos');
  end if;
  return new;
end $$;
drop trigger if exists zz_notif_insumos on public.pedidos_insumos;
create trigger zz_notif_insumos after insert or update on public.pedidos_insumos
  for each row execute function public.notif_insumos();

create or replace function public.notif_ordenes()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  local  text := coalesce((select nombre from sucursales where id = new.sucursal_id), '-');
  equipo text := trim(coalesce(new.equipo_marca, '') || ' ' || coalesce(new.equipo_modelo, ''));
  paso   text;
begin
  -- El cliente confirmó: repuesto a pedir (a administración)
  if new.repuesto_estado = 'a_pedir' and (tg_op = 'INSERT' or old.repuesto_estado is distinct from 'a_pedir') then
    perform hub_notificar('admins', 'Repuesto a pedir · ' || local,
      coalesce(new.repuesto_desc, '-') || coalesce(' (' || new.calidad || ')', '') || ' · Orden ' || new.numero || ' ' || equipo,
      '/app/ordenes');
  end if;
  if tg_op = 'UPDATE' then
    -- Recorrido del repuesto (al local y al técnico)
    if new.repuesto_estado is distinct from old.repuesto_estado and new.repuesto_estado in ('pedido', 'en_camino', 'llego') then
      paso := case new.repuesto_estado when 'pedido' then 'pedido' when 'en_camino' then 'en camino al taller' else 'llegó al taller' end;
      perform hub_notificar('local:' || new.sucursal_id, 'Repuesto ' || paso,
        'Orden ' || new.numero || ' · ' || equipo || coalesce(' · ' || new.repuesto_desc, ''), '/app/ordenes');
      if new.tecnico_estado is not null and new.repuesto_estado in ('en_camino', 'llego') and reclamos_rol() <> 'tecnico' then
        perform hub_notificar('tecnico', 'Repuesto ' || paso,
          'Orden ' || new.numero || ' · ' || equipo || coalesce(' · ' || new.repuesto_desc, ''), '/app/ordenes');
      end if;
    end if;
    -- Orden enviada al técnico
    if old.tecnico_estado is null and new.tecnico_estado is not null then
      perform hub_notificar('tecnico', 'Orden nueva para el taller',
        'Orden ' || new.numero || ' · ' || local || ' · ' || equipo || ' · ' || new.falla, '/app/ordenes');
    end if;
    -- El técnico escribió el diagnóstico
    if new.diagnostico_at is distinct from old.diagnostico_at and new.diagnostico_at is not null
       and new.tecnico_estado is not distinct from old.tecnico_estado then
      perform hub_notificar('local:' || new.sucursal_id, 'Diagnóstico listo',
        'Orden ' || new.numero || ' · ' || equipo || ' · ' || coalesce(new.diagnostico, ''), '/app/ordenes');
    end if;
    -- El técnico terminó
    if new.tecnico_estado is distinct from old.tecnico_estado and new.tecnico_estado in ('terminado', 'sin_solucion') then
      perform hub_notificar('local:' || new.sucursal_id,
        case new.tecnico_estado when 'terminado' then 'Técnico: terminado' else 'Técnico: sin solución' end,
        'Orden ' || new.numero || ' · ' || equipo || ' · ' || coalesce(new.diagnostico, '') || ' · Revisala y pasala a Terminadas',
        '/app/ordenes');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists zz_notif_ordenes on public.ordenes;
create trigger zz_notif_ordenes after insert or update on public.ordenes
  for each row execute function public.notif_ordenes();

-- 7. En los casos: "Corresponde nota de crédito" (en vez de "autorizada") en el historial
create or replace function public.reclamos_al_actualizar()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  quien text := coalesce(nullif(trim(new.modificado_por), ''), reclamos_nombre());
begin
  new.updated_at := now();
  if new.estado is distinct from old.estado then
    if new.estado = 'resuelto' then new.resuelto_at := now(); end if;
    insert into reclamos_eventos (reclamo_id, autor, tipo, texto)
    values (new.id, quien, 'cambio_estado', 'Estado: ' || old.estado || ' → ' || new.estado);
  end if;
  if new.color is distinct from old.color then
    insert into reclamos_eventos (reclamo_id, autor, tipo, texto)
    values (new.id, quien, 'cambio_estado', 'Color: ' || coalesce(old.color, '-') || ' → ' || new.color);
  end if;
  if new.nota_credito_autorizada_por is distinct from old.nota_credito_autorizada_por
     and new.nota_credito_autorizada_por is not null then
    insert into reclamos_eventos (reclamo_id, autor, tipo, texto)
    values (new.id, quien, 'autorizacion',
            'Corresponde nota de crédito' || coalesce(' · N° ' || nullif(new.nota_credito_nro, ''), ''));
  end if;
  return new;
end $$;

-- 8. Notas de crédito usadas hace más de 3 meses: se borran solas --------
-- (las llama una vez por día el archivo de fotos de Hostinger, que borra sus fotos)
alter table public.reclamos drop constraint if exists reclamos_nc_id_fkey;
alter table public.reclamos add constraint reclamos_nc_id_fkey
  foreign key (nc_id) references public.notas_credito(id) on delete set null;

create or replace function public.nc_purgar_usadas()
returns setof text language sql security definer set search_path = public as $$
  delete from notas_credito
   where estado = 'usada' and usada_at < now() - interval '3 months'
  returning foto
$$;
grant execute on function public.nc_purgar_usadas() to anon, authenticated;
