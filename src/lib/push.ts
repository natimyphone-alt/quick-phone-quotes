import { supabase } from "@/integrations/supabase/client";

// Clave pública de notificaciones (la privada está solo en Supabase)
const VAPID_PUBLICA = "BAI28gnYT67QIk0pvGJ8q4M_q-Y2sfDB8PKt73tbYiI_mkejchayHYPfh9-9zU81OfrPDb-sDvNQWGfhR0sfT0c";

export type EstadoPush = "no_soportado" | "bloqueado" | "activo" | "inactivo";

const soportado = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function claveBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const s = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}

export async function estadoPush(): Promise<EstadoPush> {
  if (!soportado()) return "no_soportado";
  if (Notification.permission === "denied") return "bloqueado";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "activo" : "inactivo";
}

// Pide permiso, registra el aparato y lo guarda en Supabase
export async function activarPush(): Promise<EstadoPush> {
  if (!soportado()) return "no_soportado";
  const permiso = await Notification.requestPermission();
  if (permiso !== "granted") return permiso === "denied" ? "bloqueado" : "inactivo";
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveBytes(VAPID_PUBLICA) });
  const j: any = sub.toJSON();
  const { error } = await (supabase as any).rpc("push_guardar", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
  if (error) throw new Error(error.message);
  return "activo";
}

// Al iniciar sesión: si el aparato ya tenía las notificaciones activas, actualiza a qué usuario pertenece
export async function refrescarPush() {
  if (!soportado() || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const j: any = sub.toJSON();
  await (supabase as any).rpc("push_guardar", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
}

// Al cerrar sesión: este aparato deja de recibir avisos
export async function desactivarPush() {
  if (!soportado()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await (supabase as any).rpc("push_borrar", { p_endpoint: sub.endpoint });
  await sub.unsubscribe();
}
