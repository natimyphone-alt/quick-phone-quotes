// Qué secciones del Hub ve cada rol
export type Seccion = "presupuestos" | "ordenes" | "pendientes" | "catalogo" | "historial" | "configuracion" | "insumos";

export function puedeVer(rol: string | null | undefined, seccion: Seccion): boolean {
  const r = rol || "";
  if (r === "administrador") return true;
  if (r === "tecnico") return seccion === "ordenes";
  // Encargados, locales y usuarios sin rol: sin catálogo, historial ni configuración
  return seccion === "presupuestos" || seccion === "ordenes" || seccion === "pendientes" || seccion === "insumos";
}
