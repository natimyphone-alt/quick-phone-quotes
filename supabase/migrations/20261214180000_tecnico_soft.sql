-- =====================================================================
-- MyPhone Hub · TÉCNICO SOFT
--   - Usuario nuevo: myphoneservicetecnico+soft@gmail.com (técnico, área SOFT).
--   - Las órdenes SOFT van directo a él (antes iban a "Mi taller" de admin).
--     IPHONE sigue en "Mi taller" de administración.
--   - Trabaja igual que Rigo: diagnóstico, Terminado con fotos, Sin solución,
--     historial y alertas de 1 y 2 días hábiles. Sin liquidación.
--   - Botón "No es precio regular": carga mano de obra y detalle → les llega a
--     Nati y Vane (los vendedores no lo ven) → ustedes ponen el presupuesto
--     final y lo mandan al local → el local marca si el cliente aceptó → al
--     técnico le llega el aviso (nunca ve el precio final). Igual que PC.
--
-- ANTES de correr esto, crear el usuario en Supabase:
--   Authentication → Users → Add user → Create new user (tildar "Auto Confirm User")
--     myphoneservicetecnico+soft@gmail.com   ·   clave: MyrepaSoft
--
-- Pegar completo en Supabase → SQL Editor → Run. Se puede correr más de una vez.
-- =====================================================================

-- 1. Usuario -------------------------------------------------------------
insert into public.usuarios (nombre, email, rol, area, sucursal_id)
select 'Técnico SOFT', 'myphoneservicetecnico+soft@gmail.com', 'tecnico', 'soft',
       coalesce((select u.sucursal_id from public.usuarios u where u.rol = 'tecnico' and u.sucursal_id is not null limit 1),
                (select min(id) from public.sucursales))
where not exists (select 1 from public.usuarios u where lower(u.email) = 'myphoneservicetecnico+soft@gmail.com');
update public.usuarios set rol = 'tecnico', area = 'soft'
 where lower(email) = 'myphoneservicetecnico+soft@gmail.com';

-- A dónde le llegan los avisos al técnico SOFT
create or replace function public.soft_destino()
returns text language sql immutable as $$ select 'email:myphoneservicetecnico+soft@gmail.com'::text $$;

-- El celular del técnico SOFT no recibe los avisos de Rigo
create or replace function public.push_guardar(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
declare
  u record;
  r text;
begin
  select * into u from usuarios where lower(email) = lower(auth.jwt() ->> 'email') limit 1;
  r := coalesce(u.rol, '');
  if r = 'tecnico' and coalesce(u.area, 'hard') = 'pc' then r := 'tecnico_pc'; end if;
  if r = 'tecnico' and coalesce(u.area, 'hard') = 'soft' then r := 'tecnico_soft'; end if;
  insert into push_suscripciones (user_id, email, rol, sucursal_id, endpoint, p256dh, auth)
  values (auth.uid(), auth.jwt() ->> 'email', r, u.sucursal_id, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, email = excluded.email, rol = excluded.rol, sucursal_id = excluded.sucursal_id,
        p256dh = excluded.p256dh, auth = excluded.auth, updated_at = now();
end $$;
-- Si ya había activado las notificaciones antes de correr esto
update public.push_suscripciones set rol = 'tecnico_soft'
 where lower(email) = 'myphoneservicetecnico+soft@gmail.com';

-- Campanita y contadores: el técnico SOFT no ve los de Rigo
create or replace function public.hub_mis_destinos()
returns text[] language plpgsql stable security definer set search_path = public as $$
declare
  r text := coalesce(reclamos_rol(), '');
  suc text := nullif(reclamos_mi_sucursal(), '');
  yo text := 'email:' || lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if r = 'administrador' then return array['admins', yo]; end if;
  if r = 'tecnico' then
    return array[case tec_mi_area() when 'pc' then 'tecnico_pc' when 'soft' then 'tecnico_soft' else 'tecnico' end, yo];
  end if;
  if r <> '' and suc is not null then return array['local:' || suc, yo]; end if;
  return array[yo];
end $$;

-- 2. Taller: Rigo (HARD), técnico SOFT, administración (IPHONE) -----------
drop function if exists public.tecnico_mis_ordenes();
create or replace function public.tecnico_mis_ordenes()
returns table (
  id bigint, numero text, local text, equipo_tipo text, equipo_marca text, equipo_modelo text, equipo_serie text,
  falla text, ingreso_checklist jsonb, ingreso text, accesorios text, tipo_ingreso text, repuesto_desc text, calidad text,
  confirmada boolean, repuesto_estado text, tecnico_estado text, diagnostico text, pin text, patron text,
  tecnico_asignada_at timestamptz, tecnico_actualizado_at timestamptz,
  estado text, fotos_tecnico text[], tecnico_terminado_at timestamptz, liquidada boolean, area text,
  cot_detalle text, cot_mano_obra numeric, cot_enviado_at timestamptz, cot_respuesta text, cot_respuesta_at timestamptz
) language plpgsql security definer set search_path = public as $$
declare
  areas text[];
  soy_tecnico boolean := reclamos_rol() = 'tecnico';
begin
  if soy_tecnico and tec_mi_area() = 'hard' then areas := array['hard'];
  elsif soy_tecnico and tec_mi_area() = 'soft' then areas := array['soft'];
  elsif reclamos_rol() = 'administrador' then areas := array['iphone'];
  elsif reclamos_puede_gestionar() then areas := array['hard'];
  else raise exception 'Solo para el técnico';
  end if;
  return query
  select o.id, o.numero, s.nombre::text, o.equipo_tipo, o.equipo_marca, o.equipo_modelo, o.equipo_serie,
         o.falla, o.ingreso_checklist, o.ingreso_estado, o.accesorios, o.tipo_ingreso, o.repuesto_desc, o.calidad,
         o.confirmada, o.repuesto_estado, o.tecnico_estado, o.diagnostico,
         case when o.estado = 'en_taller' then c.pin end, case when o.estado = 'en_taller' then c.patron end,
         o.tecnico_asignada_at, o.tecnico_actualizado_at,
         o.estado::text, o.fotos_tecnico, o.tecnico_terminado_at,
         exists (select 1 from tecnico_liquidacion_items i where i.orden_id = o.id),
         o.area,
         p.repuesto, p.mano_obra, p.tecnico_enviado_at, p.respuesta, p.respuesta_at
    from ordenes o
    left join sucursales s on s.id = o.sucursal_id
    left join ordenes_clave c on c.orden_id = o.id
    left join ordenes_pc p on p.orden_id = o.id and o.area = 'soft'
   where o.tecnico_estado is not null
     and coalesce(o.area, 'hard') = any(areas)
     and (o.estado = 'en_taller' or o.tecnico_estado in ('terminado', 'sin_solucion'))
   order by coalesce(o.tecnico_terminado_at, o.tecnico_actualizado_at, o.tecnico_asignada_at) desc
   limit 400;
end $$;

-- Cada técnico solo toca las órdenes de su área (Rigo HARD, SOFT su técnico)
create or replace function public.tecnico_actualizar(p_id bigint, p_estado text, p_diagnostico text, p_fotos text[] default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  o record;
  quien text := reclamos_nombre();
  diag text := nullif(trim(coalesce(p_diagnostico, '')), '');
  fotos text[];
begin
  if not (reclamos_rol() = 'tecnico' or reclamos_puede_gestionar()) then
    raise exception 'Solo para el técnico';
  end if;
  if p_estado is not null and p_estado not in ('ingresado', 'terminado', 'sin_solucion') then
    raise exception 'Estado no válido';
  end if;
  select * into o from ordenes where id = p_id;
  if not found or o.tecnico_estado is null then raise exception 'Esta orden no está asignada al técnico'; end if;
  if reclamos_rol() = 'tecnico' and (tec_mi_area() not in ('hard', 'soft') or coalesce(o.area, 'hard') <> tec_mi_area()) then
    raise exception 'Esta orden no es de tu taller';
  end if;
  if o.estado <> 'en_taller' then raise exception 'La orden ya no está en taller'; end if;
  if p_estado in ('terminado', 'sin_solucion') and coalesce(diag, o.diagnostico) is null then
    raise exception 'Escribí el diagnóstico antes de terminar';
  end if;
  fotos := coalesce(o.fotos_tecnico, '{}') || coalesce(p_fotos, '{}');
  if p_estado = 'terminado' and coalesce(array_length(fotos, 1), 0) = 0 then
    raise exception 'Subí al menos una foto de cómo quedó el equipo';
  end if;
  -- SOFT sin precio regular: no se termina hasta que el cliente acepte
  if p_estado = 'terminado' and o.area = 'soft' and exists (
       select 1 from ordenes_pc where orden_id = p_id and tecnico_enviado_at is not null and coalesce(respuesta, '') <> 'acepto') then
    raise exception 'Esperá que el cliente acepte el presupuesto antes de terminar';
  end if;
  if p_estado = 'ingresado' and exists (select 1 from tecnico_liquidacion_items where orden_id = p_id) then
    raise exception 'Esta reparación ya está en una liquidación enviada';
  end if;
  perform set_config('ordenes.desde_funcion', 'si', true);
  update ordenes
     set tecnico_estado = coalesce(p_estado, tecnico_estado),
         diagnostico = coalesce(diag, diagnostico),
         diagnostico_at = case when diag is distinct from o.diagnostico and diag is not null then now() else diagnostico_at end,
         fotos_tecnico = fotos,
         tecnico_terminado_at = case when p_estado = 'terminado' then now()
                                     when p_estado is not null then null
                                     else tecnico_terminado_at end,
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
  if coalesce(array_length(p_fotos, 1), 0) > 0 then
    insert into ordenes_eventos (orden_id, autor, texto)
    values (p_id, quien, 'Técnico subió ' || array_length(p_fotos, 1) || ' foto(s) de cómo quedó');
  end if;
end $$;
grant execute on function public.tecnico_mis_ordenes(), public.tecnico_actualizar(bigint, text, text, text[]) to authenticated;

-- 3. "No es precio regular" (técnico SOFT) --------------------------------
-- Usa la misma tabla que PC: detalle (repuesto), mano de obra, presupuesto final y respuesta.
create or replace function public.soft_cotizar(p_id bigint, p_detalle text, p_mano_obra numeric)
returns void language plpgsql security definer set search_path = public as $$
declare
  o record;
  quien text := reclamos_nombre();
  det text := nullif(trim(coalesce(p_detalle, '')), '');
begin
  if not (reclamos_rol() = 'tecnico' and tec_mi_area() = 'soft') then raise exception 'Solo para el técnico SOFT'; end if;
  select * into o from ordenes where id = p_id;
  if not found or o.area <> 'soft' then raise exception 'Esta orden no es SOFT'; end if;
  if o.estado <> 'en_taller' then raise exception 'La orden ya no está en taller'; end if;
  if det is null then raise exception 'Escribí el detalle de la reparación'; end if;
  if p_mano_obra is null or p_mano_obra <= 0 then raise exception 'Poné el precio de tu mano de obra'; end if;
  -- Si ya había un presupuesto enviado, se arranca de nuevo
  insert into ordenes_pc (orden_id, repuesto, mano_obra, tecnico_enviado_at)
  values (p_id, det, p_mano_obra, now())
  on conflict (orden_id) do update
    set repuesto = excluded.repuesto, mano_obra = excluded.mano_obra, tecnico_enviado_at = now(),
        presupuesto_final = null, presupuesto_nota = null, enviado_local_at = null, enviado_por = null,
        respuesta = null, respuesta_at = null, respuesta_por = null;
  insert into ordenes_eventos (orden_id, autor, texto) values (p_id, quien, 'Técnico SOFT: no es precio regular (presupuesto a administración)');
  perform hub_notificar('admins', 'SOFT: no es precio regular · Orden ' || o.numero,
    trim(coalesce(o.equipo_marca, '') || ' ' || coalesce(o.equipo_modelo, '')) || ' · Mano de obra ' || tec_plata(p_mano_obra)
      || ' · ' || left(det, 100),
    '/app/ordenes');
end $$;
revoke execute on function public.soft_cotizar(bigint, text, numeric) from public, anon;
grant execute on function public.soft_cotizar(bigint, text, numeric) to authenticated;

-- Administradores: lista de PC o de SOFT (en SOFT solo las que no son precio regular)
drop function if exists public.pc_admin_lista();
drop function if exists public.pc_admin_lista(text);
create or replace function public.pc_admin_lista(p_area text default 'pc')
returns table (
  id bigint, numero text, local text, sucursal_id bigint, cliente_nombre text, cliente_telefono text,
  equipo_tipo text, equipo_marca text, equipo_modelo text, falla text, estado text, tecnico_estado text, diagnostico text,
  created_at timestamptz, repuesto text, mano_obra numeric, tecnico_enviado_at timestamptz,
  presupuesto_final numeric, presupuesto_nota text, enviado_local_at timestamptz, enviado_por text,
  respuesta text, respuesta_at timestamptz, respuesta_por text
) language plpgsql security definer set search_path = public as $$
begin
  if reclamos_rol() <> 'administrador' then raise exception 'Solo para administradores'; end if;
  if p_area not in ('pc', 'soft') then raise exception 'Área no válida'; end if;
  return query
  select o.id, o.numero, s.nombre::text, o.sucursal_id, o.cliente_nombre, o.cliente_telefono,
         o.equipo_tipo, o.equipo_marca, o.equipo_modelo, o.falla, o.estado::text, o.tecnico_estado, o.diagnostico,
         o.created_at, p.repuesto, p.mano_obra, p.tecnico_enviado_at,
         p.presupuesto_final, p.presupuesto_nota, p.enviado_local_at, p.enviado_por,
         p.respuesta, p.respuesta_at, p.respuesta_por
    from ordenes o
    left join sucursales s on s.id = o.sucursal_id
    left join ordenes_pc p on p.orden_id = o.id
   where o.area = p_area
     and (p_area = 'pc' or p.tecnico_enviado_at is not null)
     and (o.estado = 'en_taller' or o.created_at > now() - interval '60 days')
   order by (o.estado = 'en_taller') desc, o.created_at desc
   limit 200;
end $$;
revoke execute on function public.pc_admin_lista(text) from public, anon;
grant execute on function public.pc_admin_lista(text) to authenticated;

-- Administradores: presupuesto final al local (PC o SOFT)
create or replace function public.pc_enviar_local(p_id bigint, p_presupuesto numeric, p_nota text)
returns void language plpgsql security definer set search_path = public as $$
declare
  o record;
  quien text := reclamos_nombre();
begin
  if reclamos_rol() <> 'administrador' then raise exception 'Solo para administradores'; end if;
  if p_presupuesto is null or p_presupuesto <= 0 then raise exception 'Poné el presupuesto final'; end if;
  select * into o from ordenes where id = p_id;
  if not found or o.area not in ('pc', 'soft') then raise exception 'Esta orden no es de PC ni SOFT'; end if;
  if not exists (select 1 from ordenes_pc where orden_id = p_id and tecnico_enviado_at is not null) then
    raise exception 'El técnico todavía no envió el detalle';
  end if;
  update ordenes_pc
     set presupuesto_final = p_presupuesto, presupuesto_nota = nullif(trim(coalesce(p_nota, '')), ''),
         enviado_local_at = now(), enviado_por = quien, respuesta = null, respuesta_at = null, respuesta_por = null
   where orden_id = p_id;
  insert into ordenes_eventos (orden_id, autor, texto)
  values (p_id, quien, 'Presupuesto enviado al local: ' || tec_plata(p_presupuesto));
  perform hub_notificar('local:' || o.sucursal_id, 'Presupuesto ' || upper(o.area) || ' · Orden ' || o.numero,
    tec_plata(p_presupuesto) || ' · ' || coalesce(o.cliente_nombre, '') || '. Consultá al cliente y marcá si aceptó.',
    '/app/ordenes');
end $$;

-- Local: el cliente aceptó o no (le avisa al técnico del área)
create or replace function public.pc_responder(p_id bigint, p_acepto boolean, p_nombre text)
returns void language plpgsql security definer set search_path = public as $$
declare
  o record;
  pc ordenes_pc;
  quien text := coalesce(nullif(trim(coalesce(p_nombre, '')), ''), reclamos_nombre());
  equipo text;
begin
  select * into o from ordenes where id = p_id;
  if not found then raise exception 'No existe la orden'; end if;
  if not (reclamos_puede_gestionar()
          or (reclamos_rol() not in ('', 'tecnico') and o.sucursal_id::text = reclamos_mi_sucursal())) then
    raise exception 'Sin acceso';
  end if;
  select * into pc from ordenes_pc where orden_id = p_id;
  if pc.enviado_local_at is null then raise exception 'Todavía no hay presupuesto para esta orden'; end if;
  update ordenes_pc set respuesta = case when p_acepto then 'acepto' else 'no_acepto' end,
                        respuesta_at = now(), respuesta_por = quien
   where orden_id = p_id;
  insert into ordenes_eventos (orden_id, autor, texto)
  values (p_id, quien, case when p_acepto then 'El cliente aceptó el presupuesto' else 'El cliente NO aceptó el presupuesto' end);
  equipo := trim(coalesce(o.equipo_marca, '') || ' ' || coalesce(o.equipo_modelo, ''));
  perform hub_notificar(case when o.area = 'soft' then soft_destino() else 'tecnico_pc' end,
    case when p_acepto then '✅ Orden ' || o.numero || ': el cliente confirmó' else '❌ Orden ' || o.numero || ': el cliente no confirmó' end,
    equipo || case when p_acepto then ' · Seguí con la reparación' else ' · No se repara' end, '/app/ordenes');
  perform hub_notificar('admins',
    upper(coalesce(o.area, 'pc')) || case when p_acepto then ': el cliente aceptó · Orden ' else ': el cliente no aceptó · Orden ' end || o.numero,
    equipo || case when p_acepto and pc.repuesto is not null and o.area = 'pc' then ' · Comprar repuesto: ' || left(pc.repuesto, 80) else '' end,
    '/app/ordenes');
end $$;

-- 4. Avisos de las órdenes según el área ----------------------------------
create or replace function public.notif_ordenes()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  local  text := coalesce((select nombre from sucursales where id = new.sucursal_id), '-');
  equipo text := trim(coalesce(new.equipo_marca, '') || ' ' || coalesce(new.equipo_modelo, ''));
  area   text := coalesce(new.area, 'hard');
  paso   text;
  titulo text;
  cuerpo text;
  dest_tec text := case coalesce(new.area, 'hard') when 'pc' then 'tecnico_pc' when 'soft' then soft_destino() else 'tecnico' end;
begin
  -- El cliente confirmó: repuesto a pedir (a administración)
  if new.repuesto_estado = 'a_pedir' and (tg_op = 'INSERT' or old.repuesto_estado is distinct from 'a_pedir') then
    perform hub_notificar('admins', 'Repuesto a pedir · ' || local,
      coalesce(new.repuesto_desc, '-') || coalesce(' (' || new.calidad || ')', '') || ' · Orden ' || new.numero || ' ' || equipo,
      '/app/ordenes');
  end if;

  -- Orden nueva para el taller
  if new.tecnico_estado is not null and (tg_op = 'INSERT' or old.tecnico_estado is null) then
    cuerpo := 'Orden ' || new.numero || ' · ' || local || ' · ' || equipo || ' · ' || coalesce(new.falla, '');
    if area = 'hard' then
      perform hub_notificar('tecnico', 'Orden nueva para el taller', cuerpo, '/app/ordenes');
      perform hub_notificar('admins', 'Orden HARD enviada a Rigo · ' || local, cuerpo, '/app/ordenes');
    elsif area = 'pc' then
      perform hub_notificar('tecnico_pc', 'Orden nueva de PC', cuerpo, '/app/ordenes');
      perform hub_notificar('admins', 'Orden PC enviada a Ariel · ' || local, cuerpo, '/app/ordenes');
    elsif area = 'soft' then
      perform hub_notificar(soft_destino(), 'Orden nueva SOFT', cuerpo, '/app/ordenes');
      perform hub_notificar('admins', 'Orden SOFT enviada al técnico SOFT · ' || local, cuerpo, '/app/ordenes');
    else
      perform hub_notificar('admins', 'Orden ' || upper(area) || ' para administración · ' || local, cuerpo, '/app/ordenes');
    end if;
  end if;

  if tg_op = 'UPDATE' then
    -- Recorrido del repuesto (al local y al técnico del área)
    if new.repuesto_estado is distinct from old.repuesto_estado and new.repuesto_estado in ('pedido', 'en_camino', 'llego') then
      paso := case new.repuesto_estado when 'pedido' then 'pedido' when 'en_camino' then 'en camino al taller' else 'llegó al taller' end;
      perform hub_notificar('local:' || new.sucursal_id, 'Repuesto ' || paso,
        'Orden ' || new.numero || ' · ' || equipo || coalesce(' · ' || new.repuesto_desc, ''), '/app/ordenes');
      if new.tecnico_estado is not null and new.repuesto_estado in ('en_camino', 'llego') and reclamos_rol() <> 'tecnico'
         and area in ('hard', 'pc', 'soft') then
        perform hub_notificar(dest_tec, 'Repuesto ' || paso,
          'Orden ' || new.numero || ' · ' || equipo || coalesce(' · ' || new.repuesto_desc, ''), '/app/ordenes');
      end if;
    end if;
    -- Diagnóstico (en PC va por el circuito del presupuesto)
    if new.diagnostico_at is distinct from old.diagnostico_at and new.diagnostico_at is not null
       and new.tecnico_estado is not distinct from old.tecnico_estado and area <> 'pc' then
      cuerpo := 'Orden ' || new.numero || ' · ' || equipo || ' · ' || coalesce(new.diagnostico, '');
      perform hub_notificar('local:' || new.sucursal_id, 'Diagnóstico listo', cuerpo, '/app/ordenes');
      if area in ('hard', 'soft') then
        perform hub_notificar('admins', 'Diagnóstico listo · ' || local, cuerpo, '/app/ordenes');
      end if;
    end if;
    -- Terminado / sin solución (al local y a los administradores)
    if new.tecnico_estado is distinct from old.tecnico_estado and new.tecnico_estado in ('terminado', 'sin_solucion') then
      titulo := case new.tecnico_estado when 'terminado' then 'Técnico: terminado' else 'Técnico: sin solución' end;
      cuerpo := 'Orden ' || new.numero || ' · ' || equipo || ' · ' || coalesce(new.diagnostico, '');
      perform hub_notificar('local:' || new.sucursal_id, titulo, cuerpo || ' · Revisala y pasala a Terminadas', '/app/ordenes');
      if area in ('hard', 'pc', 'soft') then
        perform hub_notificar('admins', titulo || ' · ' || local, cuerpo, '/app/ordenes');
      end if;
    end if;
  end if;
  return new;
end $$;

-- 5. Alertas de 1 y 2 días hábiles: Rigo (HARD) y técnico SOFT ------------
create or replace function public.tecnico_alertas_revisar()
returns void language plpgsql security definer set search_path = public as $$
declare
  ahora timestamp := now() at time zone 'America/Argentina/Buenos_Aires';
  o record;
  horas numeric;
  local text;
  a ordenes_alertas;
  dest text;
  equipo text;
begin
  if extract(hour from ahora) < 9 or extract(hour from ahora) >= 20 then return; end if;
  for o in
    select * from ordenes
     where estado = 'en_taller' and tecnico_estado = 'ingresado' and coalesce(area, 'hard') in ('hard', 'soft')
       and diagnostico is null and tecnico_asignada_at is not null
  loop
    horas := tec_horas_habiles(o.tecnico_asignada_at, now());
    if horas < 24 then continue; end if;
    select * into a from ordenes_alertas where orden_id = o.id;
    if a.orden_id is null or a.asignada is distinct from o.tecnico_asignada_at then
      insert into ordenes_alertas (orden_id, asignada) values (o.id, o.tecnico_asignada_at)
      on conflict (orden_id) do update set asignada = excluded.asignada, aviso1_at = null, aviso2_at = null;
      a.aviso1_at := null; a.aviso2_at := null;
    end if;
    local := coalesce((select nombre from sucursales where id = o.sucursal_id), '-');
    dest := case when o.area = 'soft' then soft_destino() else 'tecnico' end;
    equipo := trim(coalesce(o.equipo_marca, '') || ' ' || coalesce(o.equipo_modelo, ''));
    if horas >= 48 and a.aviso2_at is null then
      perform hub_notificar(dest, '🔴 Orden ' || o.numero || ' lleva 2 días en taller',
        'Recordá enviar el diagnóstico. ' || equipo || ' · ' || local, '/app/ordenes');
      perform hub_notificar('admins', 'Orden ' || o.numero || case when o.area = 'soft' then ' (SOFT)' else '' end
        || ' lleva 2 días en taller sin diagnóstico', equipo || ' · ' || local, '/app/ordenes');
      update ordenes_alertas set aviso1_at = coalesce(aviso1_at, now()), aviso2_at = now() where orden_id = o.id;
    elsif horas < 48 and a.aviso1_at is null then
      perform hub_notificar(dest, '🟡 Orden ' || o.numero || ' lleva 1 día en taller',
        'Recordá enviar el diagnóstico. ' || equipo || ' · ' || local, '/app/ordenes');
      update ordenes_alertas set aviso1_at = now() where orden_id = o.id;
    end if;
  end loop;
end $$;

-- Para revisar: el usuario nuevo
select email, rol, area from public.usuarios where lower(email) = 'myphoneservicetecnico+soft@gmail.com';
