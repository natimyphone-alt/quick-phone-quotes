function puedeVer(rol, seccion) {
  const r = rol || "";
  if (r === "administrador") return true;
  if (r === "tecnico") return seccion === "ordenes";
  return seccion === "presupuestos" || seccion === "ordenes" || seccion === "pendientes";
}
export {
  puedeVer as p
};
