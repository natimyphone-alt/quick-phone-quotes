// Sincroniza el catálogo de FV Mayorista con Supabase.
// Se corre desde la compu (como el de Patagonia Cell):
//   node scripts/sync-fv.mjs
import { createClient } from "@supabase/supabase-js";
import { reportarSync } from "./reportar-sync.mjs";

const SUPABASE_URL = "https://tyezxomrupepysxjurfj.supabase.co";
const SUPABASE_KEY = "sb_publishable_NCdzO3zzGgwKfvykdTtigA_HZjKeMiv";
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const FV_BASE = "https://www.fvmayorista.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36";

const CATEGORIAS_FV = [
  { marca: "Motorola", tipo: "Módulo", categoriaId: 1631246 },
  { marca: "Samsung", tipo: "Módulo", categoriaId: 1631245 },
  { marca: "iPhone", tipo: "Módulo", categoriaId: 1645686 },
  { marca: "TCL", tipo: "Módulo", categoriaId: 1664994 },
  { marca: "Alcatel", tipo: "Módulo", categoriaId: 1664999 },
  { marca: "ZTE", tipo: "Módulo", categoriaId: 2223371 },
  { marca: "Xiaomi", tipo: "Módulo", categoriaId: 3230741 },
  { marca: "Huawei", tipo: "Módulo", categoriaId: 3234355 },
  { marca: "Tecno", tipo: "Módulo", categoriaId: 3313430 },
  { marca: "Oppo", tipo: "Módulo", categoriaId: 3313509 },
  { marca: "Itel", tipo: "Módulo", categoriaId: 3313746 },
  { marca: "Infinix", tipo: "Módulo", categoriaId: 3313757 },
  { marca: "LG", tipo: "Módulo", categoriaId: 3319264 },
  { marca: "Nokia", tipo: "Módulo", categoriaId: 3383455 },
  { marca: "Honor", tipo: "Módulo", categoriaId: 3457887 },
  { marca: "Nubia", tipo: "Módulo", categoriaId: 3457898 },
  { marca: "Vivo", tipo: "Módulo", categoriaId: 3562066 },
  { marca: "Blackview", tipo: "Módulo", categoriaId: 3640482 },
  { marca: "Samsung", tipo: "Batería", categoriaId: 3698440 },
  { marca: "Motorola", tipo: "Batería", categoriaId: 3698441 },
  { marca: "LG", tipo: "Batería", categoriaId: 3698442 },
  { marca: "iPhone", tipo: "Batería", categoriaId: 4383701 },
];

async function obtenerSesion(){
  const res = await fetch(`${FV_BASE}/`, {
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`No se pudo obtener sesión: HTTP ${res.status}`);
  const html = await res.text();
  const tokenMatch = html.match(/<meta\s+name=["']csrf-token["']\s+content=["']([^"']+)["']/i);
  if (!tokenMatch) throw new Error("No se encontró csrf-token");
  // Las cookies de la sesión: solo "nombre=valor" de cada una (sin Path, Expires, etc.)
  const lista = typeof res.headers.getSetCookie === "function"
    ? res.headers.getSetCookie()
    : (res.headers.get("set-cookie") || "").split(/,(?=\s*[^;,=\s]+=)/);
  const cookie = lista.map(c => c.split(";")[0].trim()).filter(Boolean).join("; ");
  return { csrfToken: tokenMatch[1], cookie };
}

// Si la sesión vence en el medio (error 401), se pide una nueva y se reintenta una vez
let sesionFV = null;
async function fetchJsonFV(url, csrfToken, cookie) {
  try {
    return await fetchJsonFVUnaVez(url, sesionFV?.csrfToken || csrfToken, sesionFV?.cookie || cookie);
  } catch (e) {
    if (!/HTTP 401|HTTP 419/.test(String(e?.message))) throw e;
    sesionFV = await obtenerSesion();
    return await fetchJsonFVUnaVez(url, sesionFV.csrfToken, sesionFV.cookie);
  }
}
async function fetchJsonFVUnaVez(url, csrfToken, cookie) {
  const xsrf = /(?:^|;\s*)XSRF-TOKEN=([^;]+)/.exec(cookie || "")?.[1];
  const res = await fetch(url, {
    headers: {
      "User-Agent": UA, Accept: "application/json, text/plain, */*",
      Referer: `${FV_BASE}/`, Origin: FV_BASE, "X-Requested-With": "XMLHttpRequest",
      "X-Csrf-Token": csrfToken, ...(xsrf ? { "X-XSRF-TOKEN": decodeURIComponent(xsrf) } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
  return res.json();
}

async function fetchHtmlFV(url, csrfToken, cookie) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": UA, Accept: "text/html,application/xhtml+xml",
      Referer: `${FV_BASE}/`, "X-Csrf-Token": csrfToken,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
  return res.text();
}


function tieneStockFV(p) {
  if (!p.stock || p.stock.length === 0) return true;
  return p.stock.some((s) => s.s_ilimitado === 1 || Number(s.s_cantidad) > 0);
}

function precioRealFV(p) {
  if (p.stock && p.stock.length > 0) {
    const s = p.stock[0];
    if (s.s_oferta && s.s_precio_oferta) return Number(s.s_precio_oferta);
    if (s.s_precio) return Number(s.s_precio);
  }
  if (p.p_oferta && p.p_precio_oferta) return Number(p.p_precio_oferta);
  return Number(p.p_precio) || 0;
}

function modeloDesdeNombreFV(nombre, marca) {
  let m = nombre.replace(/^(MODULO|M[OÓ]DULO|BATERIA|BATER[IÍ]A)\s+/i, "").replace(new RegExp(`^${marca}\\s+`, "i"), "").trim();
  return m || nombre;
}

function inferirCalidadFV(nombre) {
  const n = nombre.toLowerCase();
  if (/oled/.test(n)) return "OLED";
  if (/incell|in-cell/.test(n)) return "Incell";
  return "Original";
}

async function sincronizarManualesFV(supabase, csrfToken, cookie) {
  const { data: manuales } = await supabase
    .from("productos_manuales")
    .select("url")
    .eq("activo", true)
    .eq("proveedor", "FV Mayorista");

  if (!manuales || manuales.length === 0) return { imported: 0, updated: 0, errors: 0 };

  let imported = 0, updated = 0, errors = 0;
  const ahora = new Date().toISOString();

  for (const { url } of manuales) {
    try {
      const html = await fetchHtmlFV(url, csrfToken, cookie);

      // Extraer precio del JSON embebido en la página
      const precioMatch = html.match(/"p_precio"\s*:\s*(\d+)/);
      const nombreMatch = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
      const stockMatch = html.match(/"s_cantidad"\s*:\s*(\d+)/) || html.match(/"s_ilimitado"\s*:\s*(\d+)/);

      const precio = precioMatch ? Number(precioMatch[1]) : 0;
      if (precio <= 0) { errors++; continue; }

      const nombre = nombreMatch
        ? nombreMatch[1].replace(/<[^>]+>/g, "").trim()
        : url.split("/").filter(Boolean).pop()?.replace(/-/g, " ").toUpperCase() || "Producto";

      const stock = stockMatch ? Number(stockMatch[1]) > 0 : true;
      const precioCalc = Math.round(precio * 1.21) + 10000;

      // Detectar marca y tipo desde URL
      let marca = "Desconocida";
      let tipo = "Módulo";
      if (url.includes("iphone") || url.includes("apple")) marca = "iPhone";
      else if (url.includes("samsung")) marca = "Samsung";
      else if (url.includes("motorola") || url.includes("moto")) marca = "Motorola";
      else if (url.includes("xiaomi") || url.includes("redmi")) marca = "Xiaomi";
      if (url.includes("bateria")) tipo = "Batería";

      const modelo = modeloDesdeNombreFV(nombre, marca);
      const calidad = inferirCalidadFV(nombre);

      const { data: existing } = await supabase
        .from("catalogo_repuestos").select("id")
        .eq("proveedor", "FV Mayorista").eq("url_producto", url).maybeSingle();

      const row = {
        proveedor: "FV Mayorista", marca, modelo, nombre_completo: nombre,
        tipo_repuesto: tipo, calidad, precio, precio_proveedor: precio,
        precio_calculado: precioCalc, stock, url_producto: url,
        fecha_actualizacion: ahora, ultima_sincronizacion: ahora,
      };

      if (existing?.id) {
        const { error } = await supabase.from("catalogo_repuestos").update(row).eq("id", existing.id);
        if (error) errors++; else updated++;
      } else {
        const { error } = await supabase.from("catalogo_repuestos").insert(row);
        if (error) errors++; else imported++;
      }
    } catch (e) {
      errors++;
    }
  }

  return { imported, updated, errors };
}

async function main() {
  const proveedor = "FV Mayorista";
  let imported = 0, updated = 0, errors = 0;
  await supabase.from("proveedores_config").update({ estado: "sincronizando" }).eq("nombre", proveedor);

  for (let i = 0; i < CATEGORIAS_FV.length; i++) {
    const cat = CATEGORIAS_FV[i];
    const ahora = new Date().toISOString();
    let imp = 0, upd = 0;
    try {
      const { csrfToken, cookie } = await obtenerSesion();
      for (let page = 1; page <= 50; page++) {
        const url = `${FV_BASE}/v4/product/category?filter_page=${page}&filter_order=0&filter_categories%5B%5D=${cat.categoriaId}`;
        const json = await fetchJsonFV(url, csrfToken, cookie);
        const productos = json?.data || [];
        if (productos.length === 0) break;
        for (const p of productos) {
          const precio = precioRealFV(p);
          if (precio <= 0) continue;
          const urlProducto = `${FV_BASE}/${cat.tipo === "Batería" ? "bateria-originales" : "modulos-originales"}/${cat.marca.toLowerCase()}/${p.p_link}`;
          const row = {
            proveedor, marca: cat.marca, modelo: modeloDesdeNombreFV(p.p_nombre, cat.marca), nombre_completo: p.p_nombre,
            tipo_repuesto: cat.tipo, calidad: inferirCalidadFV(p.p_nombre), precio, precio_proveedor: precio,
            precio_calculado: Math.round(precio * 1.21) + 10000, stock: tieneStockFV(p), url_producto: urlProducto,
            fecha_actualizacion: ahora, ultima_sincronizacion: ahora,
          };
          const { data: existing } = await supabase.from("catalogo_repuestos").select("id")
            .eq("proveedor", proveedor).eq("url_producto", urlProducto).maybeSingle();
          const { error } = existing?.id
            ? await supabase.from("catalogo_repuestos").update(row).eq("id", existing.id)
            : await supabase.from("catalogo_repuestos").insert(row);
          if (error) { errors++; console.log(`  Error: ${error.message}`); }
          else if (existing?.id) upd++; else imp++;
        }
        if (productos.length < 12) break;
      }
    } catch (e) {
      errors++;
      console.log(`  Error en ${cat.marca} ${cat.tipo}: ${e.message}`);
    }
    imported += imp; updated += upd;
    console.log(`(${i + 1}/${CATEGORIAS_FV.length}) ${cat.marca} ${cat.tipo}: +${imp} nuevos, ~${upd} actualizados`);
  }

  console.log("Productos cargados a mano...");
  const { csrfToken, cookie } = await obtenerSesion();
  const m = await sincronizarManualesFV(supabase, csrfToken, cookie);
  imported += m.imported; updated += m.updated; errors += m.errors;

  await supabase.from("proveedores_config").update({
    estado: "sincronizado", ultima_sincronizacion: new Date().toISOString(), notas: null,
  }).eq("nombre", proveedor);
  console.log(`\nListo FV Mayorista: +${imported} nuevos, ~${updated} actualizados, ${errors} errores.`);
  const ok = await reportarSync(supabase, proveedor, { nuevos: imported, actualizados: updated, errores: errors });
  if (!ok) process.exit(1);
}

main().catch(async e => {
  console.error("Falló la sincronización:", e.message);
  await reportarSync(supabase, "FV Mayorista", { fatal: e.message });
  process.exit(1);
});
