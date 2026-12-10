import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SECCION_DE_RUTA, useContadores } from "@/lib/novedades";
import { useLocalRepara } from "@/lib/local";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";
import { DescargarRespaldo } from "@/components/DescargarRespaldo";
import { AvisoPreciosInicio } from "@/components/EstadoPrecios";
import { puedeVer, type Seccion } from "@/lib/permisos";

const SECCION: Record<string, Seccion> = {
  "/app/illia": "presupuestos", "/app/ordenes": "ordenes", "/app/reclamos": "pendientes",
  "/app/catalogo": "catalogo", "/app/historial": "historial", "/app/insumos": "insumos",
};
import { Wrench, History, Settings, ClipboardList, Package, MessageSquareWarning, ShoppingBasket, Users, Megaphone } from "lucide-react";

export const Route = createFileRoute("/app/")({
  component: Home,
});

function Home() {
  const { isAdmin, nombre, rol } = useAuth();
  const [sinLeer, setSinLeer] = useState(0);
  const contadores = useContadores(false);
  const repara = useLocalRepara(!!rol);
  useEffect(() => {
    if (!rol || rol === "tecnico" || rol === "administrador" || rol === "encargado") return;
    (supabase as any).rpc("avisos_sin_leer").then(({ data }: any) => setSinLeer(Number(data) || 0));
  }, [rol]);

  // Organización institucional: los admins la administran; los locales entran como empleados; el técnico no la ve
  const org = isAdmin
    ? [{ to: "/app/organizacion", title: "Organización institucional", desc: "Comunicados, horarios, reglamento y empleados", icon: Users, color: "from-primary to-accent" }]
    : rol === "tecnico" ? []
    : [{ to: "/equipo", title: "Empleados", desc: "Comunicados, horarios, reglamento y protocolo", icon: Users, color: "from-primary to-accent" }];
  // Los locales que no hacen reparaciones no ven Órdenes ni Presupuestos
  const ver = (t: { to: string }) => puedeVer(rol, SECCION[t.to]) && (repara || !["/app/ordenes", "/app/illia"].includes(t.to));
  const tiles = [
    // Administración primero (no la ve el técnico)
    ...(rol && rol !== "tecnico" ? [{ to: "/app/administracion", title: "Administración", desc: "Avisos a los locales y promos de tarjetas", icon: Megaphone, color: "from-accent to-primary" }] : []),
    ...[
      { to: "/app/reclamos", title: "Pendientes", desc: "Cambios, reingresos y casos de clientes", icon: MessageSquareWarning, color: "from-accent to-primary" },
      { to: "/app/ordenes", title: "Órdenes de reparación", desc: "Ingreso, taller, entrega y ticket", icon: ClipboardList, color: "from-primary to-accent" },
    ].filter(ver),
    ...org,
    ...[
      { to: "/app/illia", title: "Presupuestos", desc: "Reparaciones con repuestos", icon: Wrench, color: "from-primary to-accent" },
      { to: "/app/insumos", title: "Pedido de insumos", desc: "Limpieza, librería y bolsas", icon: ShoppingBasket, color: "from-accent to-primary" },
      { to: "/app/catalogo", title: "Catalogo de Repuestos", desc: "Proveedores, precios, calidad", icon: Package, color: "from-accent to-primary" },
      { to: "/app/historial", title: "Historial", desc: "Buscar presupuestos", icon: History, color: "from-primary to-primary" },
    ].filter(ver),
    ...(isAdmin ? [
      { to: "/app/configuracion", title: "Configuracion", desc: "Usuarios, sucursales, precios, mano de obra", icon: Settings, color: "from-primary to-accent" },
    ] : []),
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold">Hola, {nombre || "usuario"}</h1>
        <p className="text-muted-foreground mt-1">Que queres hacer hoy?</p>
      </div>
      <AvisoPreciosInicio activo={rol === "administrador"} />
      {sinLeer > 0 && (
        <Link to="/app/administracion" className="block rounded-lg border-2 border-warning bg-warning/15 p-3">
          <div className="font-semibold flex items-center gap-2"><Megaphone className="w-4 h-4" />Tenés {sinLeer} aviso{sinLeer === 1 ? "" : "s"} de administración sin leer</div>
          <div className="text-sm">Tocá acá para leerlo{sinLeer === 1 ? "" : "s"} y confirmar.</div>
        </Link>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {tiles.map(t => {
          const Icon = t.icon;
          const nuevas = contadores[SECCION_DE_RUTA[t.to]] || 0;
          return (
            <Link key={t.to} to={t.to}>
              <Card className={`relative hover:shadow-lg transition-all hover:-translate-y-0.5 cursor-pointer h-full overflow-hidden border-2 ${nuevas ? "border-destructive/60" : "hover:border-primary/40"}`}>
                {nuevas > 0 && (
                  <span className="absolute top-3 right-3 min-w-[28px] h-7 px-2 rounded-full bg-destructive text-destructive-foreground text-sm font-bold flex items-center justify-center">
                    {nuevas > 99 ? "99+" : nuevas}
                  </span>
                )}
                <CardContent className="p-6">
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${t.color} text-white flex items-center justify-center mb-4`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <h2 className="font-semibold text-lg">{t.title}</h2>
                  <p className="text-sm text-muted-foreground mt-1">{t.desc}</p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
      {rol === "administrador" && <DescargarRespaldo />}
    </div>
  );
}