import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

// ¿El local del usuario hace reparaciones? (Peatonal y Shopping no: no ven Órdenes)
let cache: boolean | null = null;
export function useLocalRepara(activo = true) {
  const [repara, setRepara] = useState<boolean>(cache ?? true);
  useEffect(() => {
    if (!activo) return;
    (supabase as any).rpc("hub_local_repara").then(({ data, error }: any) => {
      if (error) return;   // si todavía no está instalado, se muestra todo como antes
      cache = data !== false;
      setRepara(cache);
    });
  }, [activo]);
  return repara;
}
