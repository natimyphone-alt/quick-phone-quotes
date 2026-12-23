-- =====================================================================
-- MyPhone Hub · PENDIENTES: "Nombró Defensa del Consumidor"
--   Cambia el texto "Nombró Defensa del Consumidor, abogado o redes" por
--   "Nombró Defensa del Consumidor" en el sistema y en los casos ya cargados.
--
-- Pegar completo en Supabase → SQL Editor → Run. Se puede correr más de una vez.
-- =====================================================================
do $$
declare
  f record;
begin
  for f in
    select p.oid, pg_get_functiondef(p.oid) as def
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f'
       and p.prosrc like '%Nombró Defensa del Consumidor, abogado o redes%'
  loop
    execute replace(f.def, 'Nombró Defensa del Consumidor, abogado o redes', 'Nombró Defensa del Consumidor');
  end loop;
end $$;

update public.reclamos
   set motivo_color = 'Nombró Defensa del Consumidor'
 where motivo_color = 'Nombró Defensa del Consumidor, abogado o redes';
