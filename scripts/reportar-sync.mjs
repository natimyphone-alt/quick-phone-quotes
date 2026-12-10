// Deja anotado en el Hub cómo salió la actualización de precios de un proveedor.
// Si sale mal, a Nati le aparece un cartel rojo en Inicio.
// Se considera que falló si no se pudo actualizar ni cargar ningún producto.
export async function reportarSync(supabase, proveedor, { nuevos = 0, actualizados = 0, errores = 0, fatal = null } = {}) {
  const ok = !fatal && nuevos + actualizados > 0;
  let detalle = null;
  if (fatal) detalle = `Se cortó: ${fatal}`;
  else if (!ok) detalle = "No se pudo actualizar ningún producto (puede que la página del proveedor no responda o haya cambiado).";
  else if (errores > 0) detalle = `${errores} producto${errores === 1 ? "" : "s"} con error.`;
  try {
    const { error } = await supabase.rpc("precios_sync_registrar", {
      p_proveedor: proveedor, p_ok: ok, p_nuevos: nuevos, p_actualizados: actualizados,
      p_errores: errores, p_detalle: detalle,
    });
    if (error) console.error("No se pudo avisar al Hub:", error.message);
    else console.log(`Aviso al Hub: ${ok ? "salió bien" : "FALLÓ"}`);
  } catch (e) {
    console.error("No se pudo avisar al Hub:", e?.message || e);
  }
  return ok;
}
