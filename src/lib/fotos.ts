import { supabase } from "@/integrations/supabase/client";

// Fotos del Hub: se guardan en Hostinger (carpeta privada, se borran solas a los 6 meses).
// Si Hostinger no responde (por ejemplo, probando en la compu), se guardan en Supabase.
// En la base, las fotos de Hostinger empiezan con "h:".
const API = "/api/fotos.php";

// Achica la foto: máx. 1280 px, JPEG 78 % (se siguen viendo rayas y números de serie)
export async function comprimirImagen(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bmp = await createImageBitmap(file);
    const escala = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * escala);
    canvas.height = Math.round(bmp.height * escala);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>(res => canvas.toBlob(b => res(b || file), "image/jpeg", 0.78));
  } catch {
    return file;
  }
}

async function token() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || "";
}

// Sube una foto ya achicada. ruta: por ejemplo "ordenes/1/1733000000-0.jpg"
export async function subirFoto(blob: Blob, ruta: string): Promise<string> {
  try {
    const fd = new FormData();
    fd.append("ruta", ruta);
    fd.append("foto", blob, "foto.jpg");
    const res = await fetch(API, { method: "POST", headers: { Authorization: `Bearer ${await token()}` }, body: fd });
    const j = await res.json().catch(() => null);
    if (res.ok && j?.ok) return "h:" + j.ruta;
  } catch { /* Hostinger no disponible: se usa Supabase */ }
  const { error } = await supabase.storage.from("reclamos").upload(ruta, blob, { contentType: "image/jpeg" });
  if (error) throw new Error(`No se pudo subir la foto: ${error.message}`);
  return ruta;
}

// Devuelve direcciones para mostrar las fotos (las vencidas no aparecen).
// obtenerToken: para usar otra sesión (por ejemplo, la de un empleado)
export async function urlsFotos(rutas: string[] = [], obtenerToken: () => Promise<string> = token): Promise<string[]> {
  const deHostinger = rutas.filter(r => r.startsWith("h:"));
  const deSupabase = rutas.filter(r => !r.startsWith("h:"));
  const t = deHostinger.length ? await obtenerToken() : "";
  const [h, s] = await Promise.all([
    Promise.all(deHostinger.map(async r => {
      try {
        const res = await fetch(`${API}?f=${encodeURIComponent(r.slice(2))}`, { headers: { Authorization: `Bearer ${t}` } });
        return res.ok ? URL.createObjectURL(await res.blob()) : "";
      } catch { return ""; }
    })),
    deSupabase.length
      ? supabase.storage.from("reclamos").createSignedUrls(deSupabase, 3600).then(({ data }) => (data || []).map(d => d.signedUrl || ""))
      : Promise.resolve([] as string[]),
  ]);
  return [...h, ...s].filter(Boolean);
}
