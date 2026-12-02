import { useEffect, useState } from "react";
import { Bell, BellOff, BellRing } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { activarPush, estadoPush, type EstadoPush } from "@/lib/push";

// Campanita del encabezado: activa las notificaciones en este celular o compu
export function BotonNotificaciones() {
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  useEffect(() => { estadoPush().then(setEstado).catch(() => setEstado("no_soportado")); }, []);

  const tocar = async () => {
    if (estado === "activo") return toast.success("Las notificaciones ya están activas en este aparato");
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
  return (
    <Button size="sm" variant="ghost" onClick={tocar} disabled={trabajando}
      title={estado === "activo" ? "Notificaciones activas" : "Activar notificaciones"}
      className={`text-primary-foreground hover:bg-white/10 ${estado === "inactivo" ? "animate-pulse" : ""}`}>
      <Icono className="w-4 h-4" />
      {estado === "inactivo" && <span className="ml-1 text-xs">Activar avisos</span>}
    </Button>
  );
}
