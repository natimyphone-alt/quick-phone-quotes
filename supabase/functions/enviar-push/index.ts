// Función "enviar-push" de Supabase: manda las notificaciones del Hub a los
// celulares y compus que las activaron. La llama la base de datos (hub_notificar).
// Body: { destino: "admins" | "tecnico" | "local:<id>", titulo, cuerpo, url }
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

Deno.serve(async (req) => {
  try {
    // Clave secreta del proyecto (sirve tanto con las claves nuevas como con las viejas)
    let clave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    try {
      const nuevas = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
      clave = nuevas.default || Object.values(nuevas)[0] as string || clave;
    } catch { /* se usa la clave vieja */ }
    const db = createClient(Deno.env.get("SUPABASE_URL")!, clave);
    const { data: cfg } = await db.from("config_privada").select("clave, valor");
    const c: Record<string, string> = Object.fromEntries((cfg || []).map((r: any) => [r.clave, r.valor]));

    // Solo la base de datos conoce esta clave
    if (!c.push_secreto || req.headers.get("x-hub-secreto") !== c.push_secreto) {
      return new Response("No autorizado", { status: 401 });
    }
    if (!c.vapid_publica || !c.vapid_privada) {
      return new Response("Faltan las claves de notificación (vapid_publica / vapid_privada)", { status: 500 });
    }

    const { destino, titulo, cuerpo, url } = await req.json();
    webpush.setVapidDetails("mailto:natimyphone@gmail.com", c.vapid_publica, c.vapid_privada);

    let q = db.from("push_suscripciones").select("*");
    if (destino === "admins") q = q.eq("rol", "administrador");
    else if (destino === "tecnico") q = q.eq("rol", "tecnico");
    else if (typeof destino === "string" && destino.startsWith("local:")) {
      q = q.eq("sucursal_id", Number(destino.slice(6))).in("rol", ["local", "encargado"]);
    } else {
      return new Response("Destino no válido", { status: 400 });
    }
    const { data: subs, error } = await q;
    if (error) throw error;

    const payload = JSON.stringify({ titulo, cuerpo, url: url || "/app" });
    let enviadas = 0, borradas = 0;
    await Promise.all((subs || []).map(async (s: any) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { TTL: 60 * 60 * 24, urgency: "high" },
        );
        enviadas++;
      } catch (e: any) {
        // El aparato ya no existe o desactivó las notificaciones: se borra
        if (e?.statusCode === 404 || e?.statusCode === 410) {
          await db.from("push_suscripciones").delete().eq("id", s.id);
          borradas++;
        } else {
          console.error("Error enviando a", s.email, e?.statusCode, e?.body || e?.message);
        }
      }
    }));
    return Response.json({ ok: true, destinatarios: subs?.length || 0, enviadas, borradas });
  } catch (e: any) {
    console.error(e);
    return new Response(String(e?.message || e), { status: 500 });
  }
});
