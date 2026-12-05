import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Bell, BellOff, BellRing } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { activarPush, estadoPush, type EstadoPush } from "@/lib/push";
import { marcarVisto, useContadores } from "@/lib/novedades";

// Campanita del encabezado: últimas notificaciones del usuario y activar los avisos en este aparato
export function BotonNotificaciones() {
  const navigate = useNavigate();
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [lista, setLista] = useState<any[] | null>(null);
  const contadores = useContadores(false);
  const sinVer = Object.values(contadores).reduce((a, b) => a + (b || 0), 0);
  useEffect(() => { estadoPush().then(setEstado).catch(() => setEstado("no_soportado")); }, []);
  useEffect(() => {
    if (!abierto) return;
    setLista(null);
    (supabase as any).rpc("hub_ultimos").then(({ data }: any) => setLista(data || []));
  }, [abierto]);

  const activar = async () => {
    if (estado === "no_soportado") {
      return toast.error("Este navegador no permite notificaciones. En iPhone: agregá el Hub a la pantalla de inicio y abrilo desde ese ícono.");
    }
    if (estado === "bloqueado") {
      return toast.error("Las notificaciones están bloqueadas: tocá el candado al lado de la dirección y permití las notificaciones.");
    }
    setTrabajando(true);
    try {
      const e = await activarPush();
      setEstado(e);
      if (e === "activo") toast.success("Listo: este aparato va a recibir las notificaciones del Hub");
      else if (e === "bloqueado") toast.error("No se dio el permiso de notificaciones");
    } catch (err: any) {
      toast.error(`No se pudieron activar: ${err?.message || err}`);
    } finally {
      setTrabajando(false);
    }
  };

  if (estado === null) return null;
  const Icono = estado === "activo" ? BellRing : estado === "inactivo" ? Bell : BellOff;
  const cuando = (s: string) => new Date(s).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="ghost" title="Notificaciones"
          className={`relative text-primary-foreground hover:bg-white/10 ${estado === "inactivo" ? "animate-pulse" : ""}`}>
          <Icono className="w-4 h-4" />
          {estado === "inactivo" && <span className="ml-1 text-xs">Activar avisos</span>}
          {sinVer > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center">
              {sinVer > 99 ? "99+" : sinVer}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] max-w-[calc(100vw-1rem)] p-0">
        <div className="px-3 py-2 border-b font-semibold text-sm">Últimas notificaciones</div>
        <div className="max-h-[60vh] overflow-y-auto divide-y">
          {lista === null && <p className="p-3 text-sm text-muted-foreground">Cargando...</p>}
          {lista?.length === 0 && <p className="p-3 text-sm text-muted-foreground">No hay notificaciones.</p>}
          {lista?.map(n => (
            <button key={n.id} type="button" onClick={() => { setAbierto(false); if (n.seccion && n.seccion !== "otros") marcarVisto(n.seccion); if (n.url) navigate({ to: n.url }); }}
              className={`w-full text-left px-3 py-2 text-sm hover:bg-muted ${n.visto ? "" : "bg-primary/10"}`}>
              <div className="flex items-start gap-2">
                {!n.visto && <span className="mt-1.5 w-2 h-2 rounded-full bg-destructive shrink-0" />}
                <div className="min-w-0">
                  <div className={n.visto ? "" : "font-semibold"}>{n.titulo}</div>
                  {n.cuerpo && <div className="text-xs text-muted-foreground line-clamp-2">{n.cuerpo}</div>}
                  <div className="text-[11px] text-muted-foreground">{cuando(n.created_at)}</div>
                </div>
              </div>
            </button>
          ))}
        </div>
        <div className="border-t p-2">
          {estado === "activo"
            ? <p className="text-xs text-center text-muted-foreground">Los avisos están activos en este aparato</p>
            : <Button size="sm" className="w-full" disabled={trabajando} onClick={activar}>Activar avisos en este aparato</Button>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
