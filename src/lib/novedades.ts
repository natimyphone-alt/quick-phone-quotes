import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

// Novedades sin ver: número por sección (Inicio y menú) y marca "Nuevo" adentro de cada sección.
// Cada usuario tiene las suyas.
const db = supabase as any;
const EVENTO = "hub-novedades";

export const SECCION_DE_RUTA: Record<string, string> = {
  "/app/reclamos": "pendientes",
  "/app/ordenes": "ordenes",
  "/app/insumos": "insumos",
  "/app/administracion": "administracion",
  "/app/organizacion": "organizacion",
  "/app/illia": "presupuestos",
};

let contadores: Record<string, number> = {};
const visitaPrevia: Record<string, string | null> = {};
const avisar = () => window.dispatchEvent(new Event(EVENTO));

export async function cargarContadores() {
  const { data, error } = await db.rpc("hub_contadores");
  if (error) return;
  contadores = Object.fromEntries((data || []).map((x: any) => [x.seccion, x.cantidad]));
  avisar();
}

// Al entrar a una sección: queda vista y se guarda cuándo había sido la visita anterior
export async function marcarVisto(seccion: string) {
  const { data, error } = await db.rpc("hub_marcar_visto", { p_seccion: seccion });
  if (error) return;
  if (!(seccion in visitaPrevia)) visitaPrevia[seccion] = data || null;
  contadores = { ...contadores, [seccion]: 0 };
  avisar();
}

function useRefrescar() {
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set(x => x + 1);
    window.addEventListener(EVENTO, f);
    return () => window.removeEventListener(EVENTO, f);
  }, []);
}

// Número de novedades por sección (se actualiza solo cada minuto y al volver a la pestaña)
export function useContadores(activo = true) {
  useRefrescar();
  useEffect(() => {
    if (!activo) return;
    cargarContadores();
    const t = setInterval(cargarContadores, 60000);
    const alVolver = () => { if (document.visibilityState === "visible") cargarContadores(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", alVolver); };
  }, [activo]);
  return contadores;
}

// ¿Esto pasó después de la visita anterior a la sección?
export function useEsNuevo(seccion: string) {
  useRefrescar();
  const previa = visitaPrevia[seccion];
  return (...fechas: (string | null | undefined)[]) =>
    !!previa && fechas.some(f => !!f && new Date(f).getTime() > new Date(previa).getTime());
}
