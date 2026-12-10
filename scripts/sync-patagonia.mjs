import puppeteer from "puppeteer";
import { createClient } from "@supabase/supabase-js";
import { reportarSync } from "./reportar-sync.mjs";

const SUPABASE_URL = "https://tyezxomrupepysxjurfj.supabase.co";
const SUPABASE_KEY = "sb_publishable_NCdzO3zzGgwKfvykdTtigA_HZjKeMiv";
const PC_BASE = "https://www.neuquenpatagoniacell.com.ar";

// Categorías según el diseño nuevo de Patagonia Cell (dic 2026).
// "marca" es la marca por defecto; si el nombre del producto dice otra marca, se usa esa.
const CATEGORIAS = [
  // Samsung
  { url: `${PC_BASE}/pantallas-modulos/samsung/galaxy-a/`, marca: "Samsung", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/samsung/galaxy-j/`, marca: "Samsung", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/samsung/galaxy-s/`, marca: "Samsung", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/samsung/galaxy-note/`, marca: "Samsung", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/samsung/`, marca: "Samsung", tipo: "Módulo" },
  // Motorola
  { url: `${PC_BASE}/pantallas-modulos/motorola/moto-e/`, marca: "Motorola", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/motorola/moto-g/`, marca: "Motorola", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/motorola/moto-one/`, marca: "Motorola", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/motorola/moto-edge/`, marca: "Motorola", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/motorola/`, marca: "Motorola", tipo: "Módulo" },
  // iPhone
  { url: `${PC_BASE}/pantallas-modulos/iphone/`, marca: "iPhone", tipo: "Módulo" },
  // Xiaomi
  { url: `${PC_BASE}/pantallas-modulos/xiaomi/redmi-note/`, marca: "Xiaomi", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/xiaomi/poco-mi/`, marca: "Xiaomi", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/xiaomi/redmi/`, marca: "Xiaomi", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/xiaomi/`, marca: "Xiaomi", tipo: "Módulo" },
  // Otras marcas
  { url: `${PC_BASE}/pantallas-modulos/modulos-infinix/`, marca: "Infinix", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/modulos-tcl/`, marca: "TCL", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/modulos-zte/`, marca: "ZTE", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/nubia/`, marca: "Nubia", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/oppo/`, marca: "Oppo", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/realme/`, marca: "Realme", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/tecno2/`, marca: "Tecno", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/lg/`, marca: "LG", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/crown-ms/`, marca: "Samsung", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/sunlong/`, marca: "Samsung", tipo: "Módulo" },
  // Service Pack (ahora separado por marca)
  { url: `${PC_BASE}/pantallas-modulos/service-pack-100-original/samsung1/`, marca: "Samsung", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/service-pack-100-original/motorola1/`, marca: "Motorola", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/service-pack-100-original/infinix2/`, marca: "Infinix", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/service-pack-100-original/zte2/`, marca: "ZTE", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/service-pack-100-original/nubia2/`, marca: "Nubia", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/service-pack-100-original/sp-tecno2/`, marca: "Tecno", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/service-pack-100-original/sp-xiaomi/`, marca: "Xiaomi", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/service-pack-100-original/sp-tcl/`, marca: "TCL", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/service-pack-100-original/sp-honor/`, marca: "Honor", tipo: "Módulo" },
  { url: `${PC_BASE}/pantallas-modulos/service-pack-100-original/sp-realme/`, marca: "Realme", tipo: "Módulo" },
  // Baterías
  { url: `${PC_BASE}/baterias3/baterias-iphone1/`, marca: "iPhone", tipo: "Batería" },
  { url: `${PC_BASE}/baterias3/baterias-samsung/`, marca: "Samsung", tipo: "Batería" },
  { url: `${PC_BASE}/baterias3/baterias-motorola/`, marca: "Motorola", tipo: "Batería" },
  { url: `${PC_BASE}/baterias3/baterias-xiaomi1/`, marca: "Xiaomi", tipo: "Batería" },
  { url: `${PC_BASE}/baterias3/baterias-lg1/`, marca: "LG", tipo: "Batería" },
];

const MARCAS_NOMBRE = [
  ["iPhone", /\biphone\b/i],
  ["Samsung", /\bsamsung\b|\bgalaxy\b/i],
  ["Motorola", /\bmotorola\b|\bmoto\b/i],
  ["Xiaomi", /\bxiaomi\b|\bredmi\b|\bpoco\b/i],
  ["Infinix", /\binfinix\b/i],
  ["TCL", /\btcl\b/i],
  ["ZTE", /\bzte\b|\bblade\b/i],
  ["Nubia", /\bnubia\b/i],
  ["Oppo", /\boppo\b/i],
  ["Realme", /\brealme\b/i],
  ["Tecno", /\btecno\b/i],
  ["Honor", /\bhonor\b/i],
  ["Huawei", /\bhuawei\b/i],
  ["LG", /\blg\b/i],
  ["Alcatel", /\balcatel\b/i],
];

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Saca "www." y deja la dirección siempre igual, para no duplicar productos
function normalizarUrl(url) {
  try {
    const u = new URL(url, PC_BASE);
    u.hostname = u.hostname.replace(/^www\./, "");
    u.search = "";
    u.hash = "";
    return u.toString();
  } catch {
    return url;
  }
}

function detectarMarca(nombre, porDefecto) {
  for (const [marca, re] of MARCAS_NOMBRE) {
    if (re.test(nombre)) return marca;
  }
  return porDefecto;
}

function inferirCalidad(nombre, cat) {
  if (/oled/i.test(nombre)) return "OLED";
  if (/incell/i.test(nombre)) return "Incell";
  if (/service.?pack/i.test(nombre)) return "Service Pack";
  if (cat && cat.tipo === "Batería" && cat.marca === "iPhone") {
    if (/sin.?flex/i.test(nombre)) return "Con condición";
    if (/con.?flex/i.test(nombre)) return "Sin condición";
    return "Con condición";
  }
  return "Calidad Original";
}

function inferirCalidadFV(nombre, tipo, marca) {
  const n = nombre.toLowerCase();
  if (/oled/.test(n)) return "OLED";
  if (/incell|in-cell/.test(n)) return "Incell";
  if (tipo === "Batería" && marca === "iPhone") {
    if (/sin.?flex/i.test(nombre)) return "Con condición";
    if (/con.?flex/i.test(nombre)) return "Sin condición";
    return "Con condición";
  }
  return "Original";
}

function sacarModelo(nombre) {
  return nombre
    .replace(/^(Módulo|Modulo|Batería|Bateria|Pantalla)\s+/i, "")
    .replace(/^(CROWN\/MS|CROWN|SUNLONG)\s+/i, "")
    .replace(/^(Samsung|Motorola|iPhone|Xiaomi|LG|Huawei|Alcatel|Infinix|TCL|ZTE|Nubia|Oppo|Realme|Tecno|Honor)\s+/i, "")
    .replace(/\s*[-–]\s*(OLED|INCELL|Original|SERVICE PACK|Calidad).*$/i, "")
    .trim() || nombre;
}

// Lee los productos de la página tal como se ven (no depende del orden del código HTML)
async function leerProductosDePagina(page) {
  return page.evaluate(() => {
    const salida = [];

    const textoPrecio = (t) => {
      const m = (t || "").match(/\$\s*([\d.]+(?:,\d+)?)/);
      if (!m) return 0;
      return Number(m[1].replace(/\./g, "").replace(",", ".")) || 0;
    };

    const links = Array.from(document.querySelectorAll('a[href*="/productos/"]'));
    const tarjetasVistas = new Set();

    for (const a of links) {
      // Buscar la "tarjeta" del producto subiendo desde el link
      let card = a;
      const miUrl = a.href.split("?")[0];
      for (let i = 0; i < 8 && card.parentElement; i++) {
        const padre = card.parentElement;
        // No subir hasta un bloque que tenga otros productos adentro
        const otros = Array.from(padre.querySelectorAll('a[href*="/productos/"]'))
          .some(x => x.href.split("?")[0] !== miUrl);
        if (otros) break;
        card = padre;
        if (card.querySelector("[data-variants]") || card.matches("[data-variants]") ||
            card.matches(".js-item-product, .item-product, .product-item, [data-product-id]")) break;
      }
      if (tarjetasVistas.has(card)) continue;
      tarjetasVistas.add(card);

      const nombreEl = card.querySelector(".js-item-name, .item-name, .product-name, h3, h2");
      const nombre = (a.getAttribute("title") || (nombreEl && nombreEl.textContent) || a.textContent || "")
        .replace(/\s+/g, " ").trim();
      if (!nombre) continue;

      let precio = 0;
      let stock = null;

      const vEl = card.matches("[data-variants]") ? card : card.querySelector("[data-variants]");
      if (vEl) {
        try {
          const variants = JSON.parse(vEl.getAttribute("data-variants"));
          if (variants && variants.length) {
            const v = variants[0];
            precio = Number(v.price_number) || 0;
            stock = v.available === true && (v.stock === null || v.stock === undefined || Number(v.stock) > 0);
          }
        } catch (e) {}
      }

      if (!precio) {
        const precioEl = card.querySelector(".js-price-display, .item-price, .price, [data-product-price]");
        precio = textoPrecio(precioEl ? precioEl.textContent : card.textContent);
      }
      if (stock === null) {
        stock = !/sin stock|agotado/i.test(card.textContent || "");
      }

      salida.push({ nombre, precio, url: a.href, stock });
    }
    return salida;
  });
}

async function obtenerTodasLasPaginasPC(page, urlBase, cat, vistosGlobal) {
  const todos = [];
  const vistosCat = new Set();
  let paginaActual = 1;
  while (paginaActual <= 30) {
    const url = paginaActual === 1 ? urlBase : `${urlBase}?page=${paginaActual}`;
    console.log(`    Página ${paginaActual}`);
    try {
      const response = await page.goto(url, { waitUntil: "networkidle2", timeout: 45000 });
      if (response && response.status() === 404) {
        console.log("    ⚠ Esta categoría ya no existe en la página (404).");
        break;
      }
      const crudos = await leerProductosDePagina(page);
      const nuevosCat = crudos.filter(p => p.precio > 0 && !vistosCat.has(normalizarUrl(p.url)));
      nuevosCat.forEach(p => vistosCat.add(normalizarUrl(p.url)));
      if (nuevosCat.length === 0) break;

      for (const p of nuevosCat) {
        const urlN = normalizarUrl(p.url);
        if (vistosGlobal.has(urlN)) continue; // ya lo leyó otra categoría
        vistosGlobal.add(urlN);
        todos.push({
          nombre: p.nombre,
          precio: p.precio,
          url: urlN,
          stock: p.stock,
          marca: detectarMarca(p.nombre, cat.marca),
          calidad: inferirCalidad(p.nombre, cat),
        });
      }
      console.log(`    → ${nuevosCat.length} productos en la página (nuevos acumulados: ${todos.length})`);
      paginaActual++;
      await new Promise(r => setTimeout(r, 800));
    } catch (e) {
      console.error(`    Error:`, e.message);
      break;
    }
  }
  if (paginaActual === 1) console.log("    ⚠ No se encontraron productos en esta categoría.");
  return todos;
}

// Guarda o actualiza un producto. Si ya existe uno con el mismo nombre, lo actualiza (no da error).
async function guardar(row) {
  const { error } = await supabase
    .from("catalogo_repuestos")
    .upsert(row, { onConflict: "proveedor,nombre_completo", ignoreDuplicates: false });
  return error;
}

async function sincronizarManualesPC(page, ahora) {
  console.log("\nSincronizando productos manuales Patagonia Cell...");
  const { data: manuales } = await supabase
    .from("productos_manuales")
    .select("url")
    .eq("activo", true)
    .eq("proveedor", "Patagonia Cell");
  if (!manuales || manuales.length === 0) { console.log("  No hay."); return; }

  let guardados = 0, errores = 0;
  for (const { url } of manuales) {
    console.log(`  Visitando: ${url}`);
    try {
      await page.goto(url, { waitUntil: "networkidle2", timeout: 45000 });
      const datos = await page.evaluate(() => {
        let precio = 0, stock = null;
        const vEl = document.querySelector("[data-variants]");
        if (vEl) {
          try {
            const v = JSON.parse(vEl.getAttribute("data-variants"))[0];
            precio = Number(v.price_number) || 0;
            stock = v.available === true && (v.stock === null || v.stock === undefined || Number(v.stock) > 0);
          } catch (e) {}
        }
        if (!precio) {
          const pEl = document.querySelector(".js-price-display, .product-price, .price");
          const m = ((pEl && pEl.textContent) || "").match(/\$\s*([\d.]+(?:,\d+)?)/);
          if (m) precio = Number(m[1].replace(/\./g, "").replace(",", ".")) || 0;
        }
        if (stock === null) stock = !/sin stock|agotado/i.test(document.body.textContent || "");
        const h1 = document.querySelector("h1");
        return { precio, stock, nombre: h1 ? h1.textContent.replace(/\s+/g, " ").trim() : "" };
      });

      if (datos.precio <= 0) { console.log("    No se pudo leer el precio."); errores++; continue; }
      const nombre = datos.nombre || url.split("/").filter(Boolean).pop()?.replace(/-/g, " ") || "Producto";
      const marca = detectarMarca(nombre + " " + url, "Desconocida");
      const tipo = url.includes("bateria") ? "Batería" : "Módulo";
      const calidad = inferirCalidad(nombre, { tipo, marca });

      const error = await guardar({
        proveedor: "Patagonia Cell", marca, modelo: sacarModelo(nombre), nombre_completo: nombre,
        tipo_repuesto: tipo, calidad, precio: datos.precio, precio_proveedor: datos.precio,
        precio_calculado: datos.precio, stock: datos.stock, url_producto: normalizarUrl(url),
        fecha_actualizacion: ahora, ultima_sincronizacion: ahora,
      });
      if (error) { console.error("    Error al guardar:", error.message); errores++; } else guardados++;
    } catch (e) {
      console.error(`    Error:`, e.message);
      errores++;
    }
    await new Promise(r => setTimeout(r, 800));
  }
  console.log(`  PC Manuales: ${guardados} guardados, ${errores} errores`);
}

function parsearProductoFV(html, url) {
  const variantsMatch = html.match(/data-variants="([^"]+)"/);
  if (!variantsMatch) return null;
  let variants = [];
  try {
    const decoded = variantsMatch[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#39;/g, "'");
    variants = JSON.parse(decoded);
  } catch { return null; }
  if (!variants.length) return null;
  const v = variants[0];
  const precio = Number(v.price_number) || 0;
  if (precio <= 0) return null;
  const stock = v.available === true && (v.stock === null || Number(v.stock) > 0);

  const tituloMatch = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const nombre = tituloMatch
    ? tituloMatch[1].replace(/<[^>]+>/g, "").trim().toUpperCase()
    : url.split("/").filter(Boolean).pop()?.replace(/-/g, " ").toUpperCase() || "Producto";

  return { nombre, precio, stock };
}

async function sincronizarManualesFV(page, ahora) {
  console.log("\nSincronizando productos manuales FV Mayorista...");
  const { data: manuales } = await supabase
    .from("productos_manuales")
    .select("url")
    .eq("activo", true)
    .eq("proveedor", "FV Mayorista");
  if (!manuales || manuales.length === 0) { console.log("  No hay."); return; }

  let guardados = 0, errores = 0;
  for (const { url } of manuales) {
    console.log(`  Visitando: ${url}`);
    try {
      await page.goto(url, { waitUntil: "networkidle2", timeout: 45000 });
      const html = await page.content();
      const producto = parsearProductoFV(html, url);
      if (!producto) { console.log(`    No se pudo parsear.`); errores++; continue; }

      console.log(`    → ${producto.nombre} $${producto.precio} stock:${producto.stock}`);

      let marca = "Desconocida";
      let tipo = "Módulo";
      if (url.includes("iphone") || url.includes("apple")) marca = "iPhone";
      else if (url.includes("samsung")) marca = "Samsung";
      else if (url.includes("motorola") || url.includes("moto")) marca = "Motorola";
      else if (url.includes("xiaomi") || url.includes("redmi")) marca = "Xiaomi";
      if (url.includes("bateria")) tipo = "Batería";

      const calidad = inferirCalidadFV(producto.nombre, tipo, marca);
      const precioCalc = Math.round(producto.precio * 1.21) + 10000;

      const modelo = producto.nombre
        .replace(/^(MODULO|M[OÓ]DULO|BATERIA|BATER[IÍ]A)\s+/i, "")
        .replace(new RegExp(`^${marca}\\s+`, "i"), "")
        .trim() || producto.nombre;

      const error = await guardar({
        proveedor: "FV Mayorista", marca, modelo, nombre_completo: producto.nombre,
        tipo_repuesto: tipo, calidad,
        precio: producto.precio, precio_proveedor: producto.precio,
        precio_calculado: precioCalc,
        stock: producto.stock, url_producto: url,
        fecha_actualizacion: ahora, ultima_sincronizacion: ahora,
      });
      if (error) { console.error("    Error al guardar:", error.message); errores++; } else guardados++;
    } catch (e) {
      console.error(`    Error:`, e.message);
      errores++;
    }
    await new Promise(r => setTimeout(r, 800));
  }
  console.log(`  FV Manuales: ${guardados} guardados, ${errores} errores`);
}

async function sincronizar() {
  console.log("Iniciando sincronización Patagonia Cell + manuales FV...\n");
  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  const page = await browser.newPage();
  await page.setUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");

  let totalGuardados = 0, totalErrores = 0, totalSinStock = 0, totalLeidos = 0;
  const ahora = new Date().toISOString();
  const vistosGlobal = new Set();
  const nombresGuardados = new Set();


  for (const cat of CATEGORIAS) {
    console.log(`Procesando ${cat.marca} ${cat.tipo} — ${cat.url.replace(PC_BASE, "")}`);
    try {
      const productos = await obtenerTodasLasPaginasPC(page, cat.url, cat, vistosGlobal);
      const conStock = productos.filter(p => p.stock).length;
      const sinStock = productos.length - conStock;
      console.log(`  → Total: ${productos.length} (${conStock} con stock, ${sinStock} sin stock)\n`);
      totalSinStock += sinStock;
      totalLeidos += productos.length;

      for (const p of productos) {
        if (!p.stock) continue;
        if (nombresGuardados.has(p.nombre)) continue; // mismo nombre repetido en la página
        nombresGuardados.add(p.nombre);

        const error = await guardar({
          proveedor: "Patagonia Cell", marca: p.marca, modelo: sacarModelo(p.nombre),
          nombre_completo: p.nombre, tipo_repuesto: cat.tipo, calidad: p.calidad,
          precio: p.precio, precio_proveedor: p.precio, precio_calculado: p.precio,
          stock: true, url_producto: p.url,
          fecha_actualizacion: ahora, ultima_sincronizacion: ahora,
        });
        if (error) { console.error("  Error al guardar:", p.nombre, "→", error.message); totalErrores++; }
        else totalGuardados++;
      }
    } catch (e) {
      console.error(`Error en ${cat.marca} ${cat.tipo}:`, e.message);
      totalErrores++;
    }
  }

  await sincronizarManualesPC(page, ahora);
  await sincronizarManualesFV(page, ahora);

  await browser.close();

  // Recién al final, y solo si se pudo leer la página: los productos que no aparecieron hoy quedan sin stock.
  // Si la página no respondió, no se toca nada (así no se vacía el catálogo por un error).
  if (totalLeidos > 0) {
    await supabase.from("catalogo_repuestos").update({ stock: false })
      .eq("proveedor", "Patagonia Cell").lt("ultima_sincronizacion", ahora);
    await supabase.from("catalogo_repuestos").update({ stock: false })
      .eq("proveedor", "Patagonia Cell").is("ultima_sincronizacion", null);
    console.log("Productos PC que ya no están en la página marcados como sin stock.");
  } else {
    console.log("No se leyó nada: el stock de Patagonia Cell queda como estaba.");
  }

  console.log(`\nFinalizado:`);
  console.log(`  PC: ${totalLeidos} leídos, ${totalGuardados} guardados/actualizados, ${totalSinStock} sin stock omitidos, ${totalErrores} errores`);
  if (totalLeidos === 0) {
    console.log("  ⚠ No se leyó ningún producto. Puede que Patagonia Cell haya vuelto a cambiar la página: avisale a Claude.");
  }
  const ok = await reportarSync(supabase, "Patagonia Cell", { actualizados: totalGuardados, errores: totalErrores });
  if (!ok) process.exit(1);
}

sincronizar().catch(async e => {
  console.error("Falló la sincronización:", e?.message || e);
  await reportarSync(supabase, "Patagonia Cell", { fatal: e?.message || String(e) });
  process.exit(1);
});