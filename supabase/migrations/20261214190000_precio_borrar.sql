-- =====================================================================
-- MyPhone Hub · BORRAR PEDIDOS DE PRECIO
--   Los administradores pueden borrar un pedido de precio (por ejemplo,
--   uno repetido). Si era una orden, queda anotado en su historial.
--
-- Pegar completo en Supabase → SQL Editor → Run. Se puede correr más de una vez.
-- =====================================================================
create or replace function public.precio_borrar(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare
  p pedidos_precio;
begin
  if reclamos_rol() <> 'administrador' then raise exception 'Solo para administradores'; end if;
  select * into p from pedidos_precio where id = p_id;
  if p.id is null then raise exception 'No existe el pedido'; end if;
  -- Si otro pedido lo usaba como "precio anterior", se suelta
  update pedidos_precio set confirma_id = null where confirma_id = p_id;
  delete from pedidos_precio where id = p_id;
  if p.orden_id is not null then
    insert into ordenes_eventos (orden_id, autor, texto)
    values (p.orden_id, reclamos_nombre(), 'Se borró el pedido de precio de: ' || p.repuesto);
  end if;
end $$;
revoke execute on function public.precio_borrar(bigint) from public, anon;
grant execute on function public.precio_borrar(bigint) to authenticated;
