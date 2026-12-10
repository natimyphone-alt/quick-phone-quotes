import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";

type Prov = {
  proveedor: string; id: number | null; ok: boolean | null; fecha: string | null;
  nuevos: number | null; actualizados: number | null; errores: number | null;
  detalle: string | null; visto: boolean; ultimo_ok: string | null;
};
type Estado = { para_mi: boolean; proveedores: Prov[] };

// Corre de lunes a sábado: si pasaron más de 54 horas sin una actualización buena, algo anda mal
const HORAS_SIN_ACTUALIZAR = 54;

function useEstadoPrecios(activo: boolean) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const cargar = () => (supabase as any).rpc("precios_sync_estado").then(({ data }: any) => setEstado(data || null));
  useEffect(() => { if (activo) cargar(); }, [activo]);
  return { estado, cargar };
}

function cuando(f: string | null) {
  if (!f) return "nunca";
  const d = new Date(f);
  const hoy = new Date();
  const ayer = new Date(); ayer.setDate(hoy.getDate() - 1);
  const hora = d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === hoy.toDateString()) return `hoy ${hora}`;
  if (d.toDateString() === ayer.toDateString()) return `ayer ${hora}`;
  return `${d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" })} ${hora}`;
}

function horasDesde(f: string | null) {
  return f ? (Date.now() - new Date(f).getTime()) / 3600000 : Infinity;
}

const CLAVE_VIEJO = "precios-aviso-viejo-visto";

// Cartel rojo en Inicio: solo para Nati, solo si algo falló
export function AvisoPreciosInicio({ activo }: { activo: boolean }) {
  const { estado, cargar } = useEstadoPrecios(activo);
  const [ocultoViejo, setOcultoViejo] = useState<string>(() => {
    try { return localStorage.getItem(CLAVE_VIEJO) || ""; } catch { return ""; }
  });
  if (!estado?.para_mi) return null;

  const fallidos = estado.proveedores.filter(p => p.ok === false && !p.visto && p.id);
  // Proveedores que hace mucho no se actualizan (por ejemplo, si la actualización ni siquiera corrió).
  // Solo si ya hubo al menos una corrida registrada, para no avisar antes de que empiece a funcionar.
  const huboAlguna = estado.proveedores.some(p => p.id);
  const viejos = huboAlguna
    ? estado.proveedores.filter(p => p.ok !== false && horasDesde(p.ultimo_ok) > HORAS_SIN_ACTUALIZAR)
    : [];
  const firmaViejos = viejos.map(p => `${p.proveedor}:${p.ultimo_ok}`).join("|");
  const mostrarViejos = viejos.length > 0 && firmaViejos !== ocultoViejo;
  if (!fallidos.length && !mostrarViejos) return null;

  const entendido = async () => {
    if (fallidos.length) {
      await (supabase as any).rpc("precios_sync_visto", { p_ids: fallidos.map(p => p.id) });
    }
    if (mostrarViejos) {
      try { localStorage.setItem(CLAVE_VIEJO, firmaViejos); } catch { /* nada */ }
      setOcultoViejo(firmaViejos);
    }
    cargar();
  };

  return (
    <div className="rounded-lg border-2 border-destructive bg-destructive/10 p-3 space-y-2">
      <div className="font-semibold flex items-center gap-2 text-destructive">
        <AlertTriangle className="w-5 h-5" />Falló la actualización automática de precios
      </div>
      <ul className="text-sm space-y-1">
        {fallidos.map(p => (
          <li key={p.proveedor}>
            <b>{p.proveedor}</b> ({cuando(p.fecha)}): {p.detalle || "no se pudo actualizar."}
            {p.ultimo_ok ? ` Última vez que salió bien: ${cuando(p.ultimo_ok)}.` : ""}
          </li>
        ))}
        {mostrarViejos && viejos.map(p => (
          <li key={`v-${p.proveedor}`}>
            <b>{p.proveedor}</b>: no se actualiza desde {cuando(p.ultimo_ok)}. Puede que la actualización no esté corriendo.
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Los precios de ese proveedor pueden estar desactualizados. Avisale a Claude o corré la actualización a mano desde GitHub.
      </p>
      <Button size="sm" variant="destructive" onClick={entendido}>Entendido</Button>
    </div>
  );
}

// Línea chica en Presupuestos (admins): cuándo se actualizó cada proveedor
export function LineaPrecios({ activo }: { activo: boolean }) {
  const { estado } = useEstadoPrecios(activo);
  if (!estado || !estado.proveedores.some(p => p.id)) return null;
  return (
    <div className="text-xs text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 px-1">
      <span>Precios actualizados:</span>
      {estado.proveedores.map(p => (
        <span key={p.proveedor} className="flex items-center gap-1">
          {p.ok === false
            ? <XCircle className="w-3.5 h-3.5 text-destructive" />
            : <CheckCircle2 className="w-3.5 h-3.5 text-success" />}
          {p.proveedor} {p.ok === false ? `falló ${cuando(p.fecha)}` : cuando(p.ultimo_ok)}
          {p.ok && p.errores ? ` (${p.errores} con error)` : ""}
        </span>
      ))}
    </div>
  );
}
