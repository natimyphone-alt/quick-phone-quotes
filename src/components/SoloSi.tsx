import { Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { puedeVer, type Seccion } from "@/lib/permisos";

// Muestra la página solo si el rol del usuario puede verla
export function SoloSi({ seccion, children }: { seccion: Seccion; children: React.ReactNode }) {
  const { loading, user, rol } = useAuth();
  if (loading || (user && rol === null)) return <p className="text-muted-foreground">Cargando...</p>;
  if (!puedeVer(rol, seccion)) {
    return (
      <div className="py-10 text-center space-y-2">
        <p className="text-muted-foreground">Esta sección no está disponible para tu usuario.</p>
        <Link to="/app" className="underline">Volver al inicio</Link>
      </div>
    );
  }
  return <>{children}</>;
}
