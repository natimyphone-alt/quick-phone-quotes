import { createFileRoute, Link } from "@tanstack/react-router";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";
import { DescargarRespaldo } from "@/components/DescargarRespaldo";
import { puedeVer, type Seccion } from "@/lib/permisos";

const SECCION: Record<string, Seccion> = {
  "/app/illia": "presupuestos", "/app/ordenes": "ordenes", "/app/reclamos": "pendientes",
  "/app/catalogo": "catalogo", "/app/historial": "historial", "/app/insumos": "insumos",
};
import { Wrench, History, Settings, ClipboardList, Package, MessageSquareWarning, ShoppingBasket, Users } from "lucide-react";

export const Route = createFileRoute("/app/")({
  component: Home,
});

function Home() {
  const { isAdmin, nombre, rol } = useAuth();

  const tiles = [
    ...[
    { to: "/app/reclamos", title: "Pendientes", desc: "Cambios, reingresos y casos de clientes", icon: MessageSquareWarning, color: "from-accent to-primary" },
    { to: "/app/ordenes", title: "Órdenes de reparación", desc: "Ingreso, taller, entrega y ticket", icon: ClipboardList, color: "from-primary to-accent" },
    { to: "/app/illia", title: "Presupuestos", desc: "Reparaciones con repuestos", icon: Wrench, color: "from-primary to-accent" },
    { to: "/app/insumos", title: "Pedido de insumos", desc: "Limpieza y librería", icon: ShoppingBasket, color: "from-accent to-primary" },
    { to: "/app/catalogo", title: "Catalogo de Repuestos", desc: "Proveedores, precios, calidad", icon: Package, color: "from-accent to-primary" },
    { to: "/app/historial", title: "Historial", desc: "Buscar presupuestos", icon: History, color: "from-primary to-primary" },
    ].filter(t => puedeVer(rol, SECCION[t.to])),
    // El técnico solo ve Órdenes
    ...(isAdmin
      ? [{ to: "/app/organizacion", title: "Organización institucional", desc: "Comunicados, horarios, reglamento y empleados", icon: Users, color: "from-primary to-accent" }]
      : rol === "tecnico" ? []
      : [{ to: "/equipo", title: "Empleados", desc: "Comunicados, horarios, reglamento y protocolo", icon: Users, color: "from-primary to-accent" }]),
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {tiles.map(t => {
          const Icon = t.icon;
          return (
            <Link key={t.to} to={t.to}>
              <Card className="hover:shadow-lg transition-all hover:-translate-y-0.5 cursor-pointer h-full overflow-hidden border-2 hover:border-primary/40">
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