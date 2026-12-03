import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Sesión de los empleados (Organización institucional).
// Se guarda aparte de la sesión del Hub: si un empleado entra desde la compu del local,
// la cuenta del local sigue abierta.
// "Recordar" = es su celular: la sesión queda guardada. Si no, se borra al cerrar el navegador.
const CLAVE = "hub-empleado-auth";
const RECORDAR = "hub-empleado-recordar";

const almacen = {
  getItem: (k: string) => localStorage.getItem(k) ?? sessionStorage.getItem(k),
  setItem: (k: string, v: string) => {
    if (localStorage.getItem(RECORDAR) === "1") localStorage.setItem(k, v);
    else sessionStorage.setItem(k, v);
  },
  removeItem: (k: string) => { localStorage.removeItem(k); sessionStorage.removeItem(k); },
};

export function recordarSesionEmpleado(si: boolean) {
  if (si) localStorage.setItem(RECORDAR, "1");
  else localStorage.removeItem(RECORDAR);
}
export const sesionRecordada = () => typeof window !== "undefined" && localStorage.getItem(RECORDAR) === "1";

let _cli: SupabaseClient | undefined;
export function supabaseEmpleado(): SupabaseClient {
  if (!_cli) {
    _cli = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, {
      auth: { storage: almacen, storageKey: CLAVE, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  }
  return _cli;
}
