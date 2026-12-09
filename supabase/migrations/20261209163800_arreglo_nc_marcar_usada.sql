-- Arreglo: "record r is not assigned yet" al marcar como usada una nota sin caso
create or replace function public.nc_marcar_usada(p_id bigint, p_reclamo bigint default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_atendido reclamos.atendido_por%type;
  v_sucursal reclamos.sucursal_id%type;
begin
  if not reclamos_puede_gestionar() then
    raise exception 'Solo un administrador o encargado puede marcar una nota de crédito como usada';
  end if;
  if p_reclamo is not null then
    select atendido_por, sucursal_id into v_atendido, v_sucursal
      from reclamos where id = p_reclamo;
  end if;
  update notas_credito
     set estado = 'usada', usada_at = now(),
         usada_por = coalesce(v_atendido, reclamos_nombre()),
         usada_sucursal_id = coalesce(v_sucursal, usada_sucursal_id),
         usada_reclamo_id = p_reclamo,
         autorizada_por = coalesce(autorizada_por, reclamos_nombre()),
         autorizada_at = coalesce(autorizada_at, now())
   where id = p_id and estado <> 'usada';
  if p_reclamo is not null then
    insert into reclamos_eventos (reclamo_id, autor, tipo, texto)
    select p_reclamo, reclamos_nombre(), 'comentario', 'Marcó como usada la nota de crédito ' || numero
      from notas_credito where id = p_id;
  end if;
end $function$;