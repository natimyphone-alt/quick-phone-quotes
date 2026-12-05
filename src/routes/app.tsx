import { createFileRoute, Outlet, useNavigate, Link, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { puedeVer } from "@/lib/permisos";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { LogOut, Home, ClipboardList, History, Settings, Package, MessageSquareWarning, ShoppingBasket, Users, Megaphone } from "lucide-react";
import { BotonNotificaciones } from "@/components/BotonNotificaciones";
import { refrescarPush, desactivarPush } from "@/lib/push";
import { SECCION_DE_RUTA, marcarVisto, useContadores } from "@/lib/novedades";
import { useLocalRepara } from "@/lib/local";

export const Route = createFileRoute("/app")({
  ssr: false,
  component: AppLayout,
});

function AppLayout() {
  const navigate = useNavigate();
  const { user, loading, isAdmin, nombre, rol } = useAuth();
  const pathname = useRouterState({ select: s => s.location.pathname });

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth" });
  }, [loading, user, navigate]);
  // Si este aparato ya tiene las notificaciones activas, queda asociado al usuario que entró
  useEffect(() => {
    if (user && rol !== null) refrescarPush().catch(() => {});
  }, [user?.id, rol]);
  // Novedades sin ver: al entrar a una sección queda vista
  const contadores = useContadores(!!user && rol !== null);
  const repara = useLocalRepara(!!user && rol !== null);
  const seccionActual = Object.entries(SECCION_DE_RUTA).find(([r]) => pathname.startsWith(r))?.[1];
  useEffect(() => {
    if (user && rol !== null && seccionActual) marcarVisto(seccionActual);
  }, [seccionActual, user?.id, rol]);

  if (loading || !user) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Cargando...</div>;
  }

  const logout = async () => {
    await desactivarPush().catch(() => {});
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  };

  const navItems = [
    { to: "/app", label: "Inicio", icon: Home, exact: true },
    ...(puedeVer(rol, "pendientes") ? [{ to: "/app/reclamos", label: "Pendientes", icon: MessageSquareWarning }] : []),
    ...(puedeVer(rol, "catalogo") ? [{ to: "/app/catalogo", label: "Catálogo", icon: Package }] : []),
    ...(puedeVer(rol, "historial") ? [{ to: "/app/historial", label: "Historial", icon: History }] : []),
    ...(repara ? [{ to: "/app/ordenes", label: "Órdenes", icon: ClipboardList }] : []),
    ...(puedeVer(rol, "insumos") ? [{ to: "/app/insumos", label: "Insumos", icon: ShoppingBasket }] : []),
    ...(rol && rol !== "tecnico" ? [{ to: "/app/administracion", label: "Administración", icon: Megaphone }] : []),
    // Organización institucional: los admins la administran; los demás abren el ingreso de empleados
    // (el técnico solo ve Órdenes)
    ...(isAdmin
      ? [{ to: "/app/organizacion", label: "Organización", icon: Users }]
      : rol === "tecnico" ? []
      : [{ to: "/equipo", label: "Empleados", icon: Users }]),
    ...(isAdmin ? [{ to: "/app/configuracion", label: "Config", icon: Settings }] : []),
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="bg-primary text-primary-foreground shadow-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/app" className="flex items-center gap-2">
            <img src="/logom_png.png" alt="MyPhone" className="w-8 h-8 rounded-full" />
            <span className="font-semibold text-sm hidden sm:inline">MyPhone Hub</span>
          </Link>
          <div className="flex items-center gap-2">
            <BotonNotificaciones />
            <span className="hidden sm:inline text-sm opacity-90">
              {nombre || user.email} {isAdmin && <span className="ml-1 text-xs bg-white/20 px-2 py-0.5 rounded">Admin</span>}
            </span>
            <Button size="sm" variant="ghost" onClick={logout} className="text-primary-foreground hover:bg-white/10">
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 pb-24 sm:pb-4">
        <Outlet />
      </main>

      <nav className="fixed bottom-0 inset-x-0 bg-card border-t shadow-lg sm:hidden z-30">
        <div className="flex overflow-x-auto max-w-md mx-auto">
          {navItems.map(item => {
            const Icon = item.icon;
            const active = item.exact ? pathname === item.to : pathname.startsWith(item.to);
            const nuevas = active ? 0 : contadores[SECCION_DE_RUTA[item.to]] || 0;
            return (
              <Link key={item.to} to={item.to}
                className={`relative flex-1 min-w-[68px] flex flex-col items-center py-2 text-xs ${active ? "text-primary font-medium" : "text-muted-foreground"}`}>
                <Icon className="w-5 h-5 mb-0.5" />
                {item.label}
                {nuevas > 0 && (
                  <span className="absolute top-1 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center">
                    {nuevas > 99 ? "99+" : nuevas}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}