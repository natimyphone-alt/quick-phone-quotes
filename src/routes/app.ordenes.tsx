import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { useEsNuevo } from "@/lib/novedades";
import { comprimirImagen, subirFoto, urlsFotos } from "@/lib/fotos";
import { Camera, CheckCircle2, KeyRound, MessageCircle, Printer, RefreshCw, Search, Send, Trash2, X } from "lucide-react";
import { abrirWhatsApp } from "@/lib/whatsapp";
import { FormPedido } from "@/components/PedirPrecio";
import { useLocalRepara } from "@/lib/local";

export const Route = createFileRoute("/app/ordenes")({
  component: OrdenesPage,
});

// Cliente de Supabase sin tipos (las tablas nuevas no están en types.ts)
const db = supabase as any;

// ------------------------------------------------------------------
// Opciones
// ------------------------------------------------------------------
const TIPOS_EQUIPO = ["Celular", "Tablet", "Notebook", "Reloj", "Consola", "Otro"];
const CALIDADES = ["Original", "OLED", "No lleva repuesto"];
const FORMAS_PAGO = ["Efectivo", "Débito", "Crédito", "QR / Mercado Pago", "Transferencia", "Nota de crédito"];
const CHECK_INGRESO: [string, string][] = [
  ["no_enciende", "No enciende"],
  ["pantalla_rota", "Pantalla rota o marcada"],
  ["tapa_rota", "Tapa trasera rota"],
  ["golpes", "Golpes"],
  ["rayas", "Rayas"],
  ["humedad", "Signos de humedad"],
  ["bateria_hinchada", "Batería hinchada"],
  ["sin_bandeja", "Sin bandeja SIM"],
  ["sin_chip", "Sin chip"],
  ["sin_sd", "Sin tarjeta SD"],
  ["faltan_botones", "Le faltan teclas o botones"],
  ["otro_taller", "Viene de otro taller"],
];
// Opciones de órdenes cargadas antes del cambio (solo para mostrarlas)
const CHECK_VIEJOS: [string, string][] = [["deja_chip", "Deja el chip"], ["deja_sd", "Deja tarjeta SD"]];
const FUNCIONES: [string, string][] = [
  ["enciende", "Enciende"],
  ["pantalla", "Pantalla y táctil"],
  ["carga", "Carga"],
  ["camaras", "Cámaras"],
  ["audio", "Audio / parlante"],
  ["microfono", "Micrófono"],
  ["senal", "Señal / WiFi"],
  ["botones", "Botones"],
  ["biometria", "Huella / Face ID"],
];
const TECNICO_ESTADOS: [string, string][] = [
  ["ingresado", "Ingresado"],
  ["terminado", "Terminado"],
  ["sin_solucion", "Sin solución"],
  // estados de antes (solo para mostrar)
  ["en_diagnostico", "En diagnóstico"],
  ["esperando_confirmacion", "Esperando confirmación"],
  ["esperando_repuesto", "Esperando repuesto"],
  ["en_reparacion", "En reparación"],
];
const tecTexto = (e?: string | null) => TECNICO_ESTADOS.find(([v]) => v === e)?.[1] ?? "";
const tecTermino = (e?: string | null) => e === "terminado" || e === "sin_solucion";
// Tipo de reparación: define a qué taller va la orden
const AREAS: [string, string, string][] = [
  ["hard", "HARD", "Va directo a Rigo"],
  ["soft", "SOFT", "Va directo al técnico SOFT"],
  ["pc", "PC", "Va directo a Ariel"],
  ["iphone", "IPHONE", "La maneja administración"],
];
const AREA_TXT: Record<string, string> = { hard: "HARD", soft: "SOFT", pc: "PC", iphone: "IPHONE" };
const AREA_DESTINO: Record<string, string> = { hard: "Enviada a Rigo (técnico)", soft: "Enviada al técnico SOFT", pc: "Enviada a Ariel (PC)", iphone: "Enviada a administración" };
// Muestra los links como links (para lo que manda Ariel)
// SOFT: precio regular según la gama del equipo
const SOFT_PRECIO = { baja: 65000, alta: 95000 } as const;
const normal = (t: any) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
function gamaSoft(marca: any, modelo: any): "baja" | "alta" | null {
  const m = normal(marca);
  let mod = normal(modelo);
  const samsung = m.includes("samsung") || /^galaxy\b/.test(mod);
  const moto = m.includes("motorola") || m === "moto" || /^moto\b/.test(mod);
  if (samsung) {
    mod = mod.replace(/^(samsung\s*)?(galaxy\s*)?/, "").replace(/^sm-?/, "").trim();
    if (/^(s\s*\d|note|z\s*(flip|fold)|z\d)/.test(mod)) return "alta";
    if (/^[amj]\s*\d/.test(mod)) return "baja";
    return null;
  }
  if (moto) {
    mod = mod.replace(/^(motorola\s*)?(moto\s*)?/, "").trim();
    if (/^(edge|razr)/.test(mod)) return "alta";
    if (/^([eg]\s*\d|g\s*(power|play|stylus|pure|fast|plus)|e\s*(plus|play)|one)/.test(mod)) return "baja";
    return null;
  }
  // Xiaomi: Redmi común baja · Redmi Note, Poco y Xiaomi con número alta
  const todo = `${m} ${mod}`.replace(/\s+/g, " ");
  if (/xiaomi|redmi|poco|\bmi\b/.test(todo)) {
    if (/redmi\s*note|\bnote\b|poco/.test(todo)) return "alta";
    if (/redmi/.test(todo)) return "baja";
    return "alta";
  }
  // Marcas de gama baja
  if (/\b(tcl|alcatel|zte|nokia|infinix|tecno|itel)\b/.test(todo)) return "baja";
  return null;
}
const textoGama = (g: "baja" | "alta" | null) => g ? `Precio regular gama ${g}: ${plata(SOFT_PRECIO[g])}` : "Sin precio regular";

function ConLinks({ texto }: { texto?: string | null }) {
  if (!texto) return null;
  const partes = texto.split(/(https?:\/\/[^\s]+)/g);
  return <span className="break-words">{partes.map((p, i) => /^https?:\/\//.test(p)
    ? <a key={i} href={p} target="_blank" rel="noreferrer" className="text-primary underline break-all">{p}</a> : p)}</span>;
}

const REPUESTO_UI: Record<string, { l: string; c: string }> = {
  a_pedir: { l: "Repuesto a pedir", c: "bg-destructive text-destructive-foreground" },
  pedido: { l: "Repuesto pedido", c: "bg-warning text-warning-foreground" },
  en_camino: { l: "Repuesto en camino al taller", c: "bg-warning text-warning-foreground" },
  llego: { l: "Repuesto llegó al taller", c: "bg-success text-success-foreground" },
};
const PASOS_REPUESTO: [string, string, string][] = [
  ["a_pedir", "A pedir", "confirmada_at"],
  ["pedido", "Pedido", "repuesto_pedido_at"],
  ["en_camino", "En camino al taller", "repuesto_en_camino_at"],
  ["llego", "Llegó al taller", "repuesto_llego_at"],
];
// El repuesto todavía no llegó al taller
const esperaRepuesto = (o: any) => o.confirmada && ["a_pedir", "pedido", "en_camino"].includes(o.repuesto_estado);
const NOTA_LEGAL = [
  "El equipo se recibe en las condiciones detalladas en el presente comprobante.",
  "El presupuesto estará sujeto a la variación del dólar durante el plazo y bajo las condiciones informadas. En caso de abonar una seña, el saldo pendiente podrá ajustarse por la variación del costo del repuesto, previa comunicación y aceptación del cliente.",
  "MyPhone no responde por fallas preexistentes ni daños ajenos al servicio realizado. Se recomienda realizar una copia de seguridad y retirar las tarjetas SIM y Micro SD.",
  "El equipo deberá retirarse dentro de los 30 días corridos desde la notificación de su disponibilidad. Vencido dicho plazo, MyPhone podrá intimar su retiro, reclamar los gastos de guarda previamente acordados y ejercer las acciones legales correspondientes.",
  "Ante la falta de pago, podrá ejercerse el derecho de retención conforme al art. 2587 del Código Civil y Comercial de la Nación, cuando se cumplan los requisitos legales.",
  "Para retirar el equipo deberá presentarse el comprobante y acreditar identidad o autorización del titular.",
  "La firma del presente implica la aceptación de las condiciones.",
];

// ------------------------------------------------------------------
// Utilidades
// ------------------------------------------------------------------
const fecha = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short", hour12: false }) : "—");
const fechaCorta = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("es-AR") : "—");
const plata = (n: any) => (n == null || n === "" ? "—" : "$" + Number(n).toLocaleString("es-AR", { maximumFractionDigits: 2 }));
const aNumero = (t: string) => {
  const n = Number(String(t).replace(/\$/g, "").replace(/\./g, "").replace(",", ".").trim());
  return Number.isFinite(n) && String(t).trim() !== "" ? n : null;
};
const limpiar = (t: string) => t.replace(/[,()%*]/g, " ").trim();
const equipoDe = (o: any) => [o.equipo_marca, o.equipo_modelo].filter(Boolean).join(" ");
const checklistTexto = (c: any) => [...CHECK_INGRESO, ...CHECK_VIEJOS].filter(([k]) => c?.[k]).map(([, l]) => l).join(", ");
const telWhatsApp = (tel?: string | null) => {
  let t = (tel || "").replace(/\D/g, "");
  if (t.startsWith("0")) t = t.slice(1);
  if (t.length === 10) t = "549" + t;
  return t;
};

async function subirFotos(files: File[], carpeta: string) {
  const rutas: string[] = [];
  for (let i = 0; i < files.length; i++) {
    const blob = await comprimirImagen(files[i]);
    rutas.push(await subirFoto(blob, `ordenes/${carpeta}/${Date.now()}-${i}.jpg`));
  }
  return rutas;
}

type Local = { id: string; nombre: string };
let localesCache: Promise<Local[]> | null = null;
// Orden fijo de los locales en las pestañas
const ORDEN_LOCALES = ["avenida", "perito", "roca", "paseo"];
const pesoLocal = (n: string) => { const i = ORDEN_LOCALES.findIndex(x => (n || "").toLowerCase().includes(x)); return i < 0 ? 99 : i; };
const ordenarLocales = <T,>(xs: T[], nombre: (x: T) => string) => [...xs].sort((a, b) => pesoLocal(nombre(a)) - pesoLocal(nombre(b)) || nombre(a).localeCompare(nombre(b)));

// Pestañas por local dentro del taller (técnico, Ariel y Mi taller): AVENIDA, PERITO, ROCA, PASEO
// El valor de cada pestaña es "avenida", "perito", "roca", "paseo" (o el nombre, para otros locales)
const esDelLocal = (o: any, v: string) => !v || (o.local || "").toLowerCase().includes(v.toLowerCase());
function PestanasTaller({ ordenes, valor, onCambio }: { ordenes: any[]; valor: string; onCambio: (v: string) => void }) {
  const otros = [...new Set(ordenes.map(o => o.local).filter((n: string) => n && pesoLocal(n) === 99))] as string[];
  const nombres = [...ORDEN_LOCALES, ...otros.sort()];
  const activas = (l: string) => ordenes.filter(o => o.estado === "en_taller" && !tecTermino(o.tecnico_estado) && esDelLocal(o, l)).length;
  const pestana = (v: string, l: string, n: number) => (
    <button key={v || "todos"} type="button" onClick={() => onCambio(v)}
      className={`px-3 py-2 rounded-md text-sm font-semibold border-2 whitespace-nowrap ${valor === v ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted"}`}>
      {l}{n > 0 && <span className={`ml-1.5 text-xs rounded-full px-1.5 ${valor === v ? "bg-white/25" : "bg-muted"}`}>{n}</span>}
    </button>
  );
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {pestana("", "TODOS", activas(""))}
      {nombres.map(l => pestana(l, l.toUpperCase(), activas(l)))}
    </div>
  );
}

// Pestañas por local (para administradores y encargados), con cuántas órdenes hay en taller en cada uno
function PestanasLocales({ valor, onCambio, recarga }: { valor: string; onCambio: (v: string) => void; recarga: number }) {
  const [locales, setLocales] = useState<Local[]>([]);
  const [sinRepa, setSinRepa] = useState<string[]>([]);
  const [enTaller, setEnTaller] = useState<Record<string, number>>({});
  useEffect(() => {
    cargarLocales().then(setLocales);
    // Los locales que no hacen reparaciones no tienen pestaña
    db.from("sucursales").select("id, hace_reparaciones").then(({ data, error }: any) => {
      if (!error) setSinRepa((data || []).filter((x: any) => x.hace_reparaciones === false).map((x: any) => String(x.id)));
    });
  }, []);
  useEffect(() => {
    db.from("ordenes").select("sucursal_id").eq("estado", "en_taller").limit(1000).then(({ data }: any) => {
      const c: Record<string, number> = {};
      for (const o of data || []) c[String(o.sucursal_id)] = (c[String(o.sucursal_id)] || 0) + 1;
      setEnTaller(c);
    });
  }, [recarga]);
  const visibles = ordenarLocales(locales.filter(l => !sinRepa.includes(l.id)), l => l.nombre);
  const total = Object.values(enTaller).reduce((a, b) => a + b, 0);
  const pestana = (v: string, l: string, n: number) => (
    <button key={v || "todos"} type="button" onClick={() => onCambio(v)}
      className={`px-3 py-2 rounded-md text-sm font-medium border-2 whitespace-nowrap ${valor === v ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted"}`}>
      {l}{n > 0 && <span className={`ml-1.5 text-xs rounded-full px-1.5 ${valor === v ? "bg-white/25" : "bg-muted"}`}>{n}</span>}
    </button>
  );
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {pestana("", "TODOS", total)}
      {visibles.map(l => pestana(l.id, l.nombre.toUpperCase(), enTaller[l.id] || 0))}
    </div>
  );
}

function cargarLocales(): Promise<Local[]> {
  if (!localesCache) {
    localesCache = (db.rpc("reclamos_sucursales") as Promise<any>).then(({ data, error }: any) => {
      if (error) { localesCache = null; return []; }
      return (data || []).map((x: any) => ({ id: String(x.id), nombre: x.nombre }));
    });
  }
  return localesCache as Promise<Local[]>;
}
const nombreLocal = (locales: Local[], id: any) => locales.find(l => l.id === String(id))?.nombre || "-";

// ------------------------------------------------------------------
// Ticket para la ticketera de 58 mm
// ------------------------------------------------------------------
const esc = (t: any) => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

function htmlTicket(o: any, local: string, imprimir = true) {
  const fila = (l: string, v: any) => (v == null || v === "" ? "" : `<div class="f"><b>${esc(l)}:</b> ${esc(v)}</div>`);
  const ingreso = [checklistTexto(o.ingreso_checklist), o.ingreso_estado].filter(Boolean).join(". ");
  const saldo = o.presupuesto != null ? Number(o.presupuesto) - Number(o.sena || 0) : null;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Orden ${esc(o.numero)}</title>
<style>
  @page { size: 58mm auto; margin: 0; }
  * { box-sizing: border-box; }
  body { width: 48mm; margin: 2mm auto; font-family: Arial, Helvetica, sans-serif; font-size: 11px; font-weight: 600; line-height: 1.25; color: #000; }
  h1 { font-size: 20px; text-align: center; margin: 0; }
  .c { text-align: center; }
  .n { font-size: 17px; font-weight: bold; text-align: center; margin: 3px 0; }
  .t { font-weight: bold; text-transform: uppercase; font-size: 10px; margin-top: 5px; border-bottom: 1px solid #000; }
  .f { margin: 1px 0; word-wrap: break-word; }
  .sep { border-top: 1px dashed #000; margin: 6px 0; }
  .firma { margin-top: 26px; border-top: 1px solid #000; text-align: center; font-size: 9.5px; }
  /* Condiciones: en mayúscula, negrita y sin justificar, para que la ticketera las imprima nítidas */
  .legal { font-size: 9px; font-weight: 700; text-transform: uppercase; text-align: left; line-height: 1.3; margin: 4px 0; letter-spacing: 0.1px; }
</style></head><body>
  <h1>MyPhone</h1>
  <div class="c">Local ${esc(local)}</div>
  <div class="n">ORDEN ${esc(o.numero)}</div>
  <div class="c">${esc(fecha(o.created_at))} · Atendió: ${esc(o.vendedor)}</div>

  <div class="t">Cliente</div>
  ${fila("Nombre", o.cliente_nombre)}${fila("Tel", o.cliente_telefono)}${fila("Dir", o.cliente_direccion)}

  <div class="t">Equipo</div>
  ${fila("Tipo", o.equipo_tipo)}${fila("Marca", o.equipo_marca)}${fila("Modelo", o.equipo_modelo)}${fila("N° serie", o.equipo_serie)}
  ${fila("Falla", o.falla)}
  ${fila("Ingresa", ingreso)}
  ${fila("Accesorios", o.accesorios || "Ninguno")}

  <div class="t">${o.tipo_ingreso === "reparacion" ? "Reparación" : "Diagnóstico"}</div>
  ${o.tipo_ingreso === "diagnostico" && o.presupuesto == null ? `<div class="f">Se informa el presupuesto después del diagnóstico.</div>` : ""}
  ${fila("Trabajo", o.repuesto_desc)}${fila("Repuesto", o.calidad)}
  ${fila("Presupuesto", o.presupuesto != null ? plata(o.presupuesto) : "")}
  ${fila("Seña", o.sena ? `${plata(o.sena)} (${o.sena_forma_pago || "-"})` : "")}
  ${fila("Saldo", saldo != null && o.sena ? plata(saldo) : "")}

  <div class="firma">Firma del cliente (acepta las condiciones)</div>

  <div class="sep"></div>
  <div class="t" style="text-align:center">Condiciones del servicio técnico</div>
  ${NOTA_LEGAL.map(p => `<p class="legal">${esc(p)}</p>`).join("")}
  <div class="c" style="font-size:9px"><b>WhatsApp: 2996 724624</b><br><b>myphoneservicetecnico@gmail.com</b></div>

  <div class="sep"></div>
  <div class="t">Retiro del equipo</div>
  <div class="firma">Firma</div>
  <div class="firma">Aclaración y DNI</div>
  <div class="firma">Fecha</div>
  <div style="height:8mm"></div>
${imprimir ? `<script>window.onload = function () { window.print(); setTimeout(function () { window.close(); }, 500); };</script>` : ""}
</body></html>`;
  return html;
}

function imprimirTicket(o: any, local: string) {
  const html = htmlTicket(o, local);
  const w = window.open("", "_blank", "width=420,height=700");
  if (!w) return toast.error("El navegador bloqueó la ventana del ticket: permití las ventanas emergentes para este sitio");
  w.document.open();
  w.document.write(html);
  w.document.close();
}

// ------------------------------------------------------------------
// Sesión
// ------------------------------------------------------------------
const CLAVE_VENDEDOR = "pendientes_vendedor";
const leerVendedor = () => { try { return localStorage.getItem(CLAVE_VENDEDOR) || ""; } catch { return ""; } };
const guardarVendedor = (v: string) => { try { localStorage.setItem(CLAVE_VENDEDOR, v); } catch { /* sin almacenamiento */ } };

type Ses = { gestor: boolean; sucursalId?: string; nombre: string; esAdmin?: boolean; filtroLocal?: string };

function OrdenesPage() {
  const repara = useLocalRepara();
  const [filtroLocal, setFiltroLocal] = useState("");
  const { user, isAdmin, nombre, sucursalId } = useAuth();
  const [rol, setRol] = useState<string | null>(null);
  const [vendedor, setVendedor] = useState("");
  const [tab, setTab] = useState("nueva");
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    if (!user) return;
    db.rpc("reclamos_rol").then(({ data }: any) => setRol(data || ""));
  }, [user?.id]);
  useEffect(() => { setVendedor(leerVendedor()); }, []);

  if (rol === null) return <p className="text-muted-foreground">Cargando...</p>;
  if (!repara) return <p className="text-muted-foreground py-8 text-center">Este local no hace reparaciones.</p>;
  const gestor = isAdmin || rol === "administrador" || rol === "encargado";
  const esAdmin = isAdmin || rol === "administrador";
  if (rol === "tecnico") return <TallerSegunArea />;
  if (!gestor && !sucursalId) return <p className="text-destructive py-8 text-center">Este usuario no tiene un local asignado.</p>;

  const ses: Ses = gestor
    ? { gestor, esAdmin, nombre: nombre || "Encargado", filtroLocal }
    : { gestor, sucursalId: String(sucursalId), nombre: vendedor || nombre || "Vendedor" };
  const recargar = () => setRecarga(r => r + 1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Órdenes de reparación</h1>
          <p className="text-sm text-muted-foreground">{gestor ? "Todos los locales" : nombre}</p>
        </div>
        {!gestor && (
          <div className="w-48 space-y-1">
            <Label className="text-xs">Vendedor de turno</Label>
            <Input value={vendedor} placeholder="Tu nombre" onChange={e => { setVendedor(e.target.value); guardarVendedor(e.target.value); }} />
          </div>
        )}
      </div>
      {gestor && <PestanasLocales valor={filtroLocal} onCambio={setFiltroLocal} recarga={recarga} />}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className={`grid w-full h-auto gap-1 grid-cols-3 ${esAdmin ? "sm:grid-cols-4" : "sm:grid-cols-5"}`}>
          <TabsTrigger value="nueva">Nueva</TabsTrigger>
          <TabsTrigger value="en_taller">En taller</TabsTrigger>
          <TabsTrigger value="terminada">Terminadas</TabsTrigger>
          <TabsTrigger value="entregada">Entregadas</TabsTrigger>
          <TabsTrigger value="repuestos">Repuestos</TabsTrigger>
          {esAdmin && <TabsTrigger value="mi_taller">Mi taller (IPHONE)</TabsTrigger>}
          {esAdmin && <TabsTrigger value="soft">SOFT (precio)</TabsTrigger>}
          {esAdmin && <TabsTrigger value="pc">PC (Ariel)</TabsTrigger>}
          {esAdmin && <TabsTrigger value="liquidaciones">Liquidaciones</TabsTrigger>}
        </TabsList>
        <TabsContent value="nueva"><NuevaOrden ses={ses} onCreada={recargar} /></TabsContent>
        {(["en_taller", "terminada", "entregada"] as const).map(e => (
          <TabsContent key={e} value={e}><ListaOrdenes ses={ses} estado={e} recarga={recarga} onCambio={recargar} /></TabsContent>
        ))}
        <TabsContent value="repuestos"><Repuestos ses={ses} recarga={recarga} onCambio={recargar} /></TabsContent>
        {esAdmin && <TabsContent value="mi_taller"><PantallaTecnico admin /></TabsContent>}
        {esAdmin && <TabsContent value="soft"><PCAdmin area="soft" /></TabsContent>}
        {esAdmin && <TabsContent value="pc"><PCAdmin /></TabsContent>}
        {esAdmin && <TabsContent value="liquidaciones"><LiquidacionesAdmin /></TabsContent>}
      </Tabs>
    </div>
  );
}

// ------------------------------------------------------------------
// Componentes chicos
// ------------------------------------------------------------------
function F({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return <div className={`space-y-1 ${full ? "sm:col-span-2" : ""}`}><Label>{label}</Label>{children}</div>;
}
function Seccion({ titulo }: { titulo: string }) {
  return <h3 className="sm:col-span-2 font-semibold border-b pb-1 mt-2">{titulo}</h3>;
}
function Elegir({ v, on, opciones, placeholder = "Elegí" }: { v: string; on: (v: string) => void; opciones: string[]; placeholder?: string }) {
  return (
    <Select value={v} onValueChange={on}>
      <SelectTrigger><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>{opciones.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
    </Select>
  );
}
// El cliente decide no hacer la reparación
function NoSeHace({ o, autor, onListo }: { o: any; autor: string; onListo: () => void }) {
  const { user } = useAuth();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [g, setG] = useState(false);
  const yaPedido = ["pedido", "en_camino", "llego"].includes(o.repuesto_estado);
  const aPendientes = Number(o.sena || 0) > 0 && yaPedido;
  const confirmar = async () => {
    if (!motivo.trim()) return toast.error("Escribí el motivo");
    if (!confirm(`¿Confirmás que la orden ${o.numero} NO SE HACE?`)) return;
    setG(true);
    const { data, error } = await db.rpc("orden_no_se_hace", { p_id: o.id, p_motivo: motivo, p_autor: autor });
    if (error) { setG(false); return toast.error(error.message); }
    // Dejó seña y el repuesto ya se pidió: el caso va a Pendientes
    if (data?.a_pendientes) {
      const { error: e2 } = await db.from("reclamos").insert({
        sucursal_id: o.sucursal_id, atendido_por: autor, cliente_nombre: o.cliente_nombre, cliente_telefono: o.cliente_telefono,
        tipo: "varios", producto_u_orden: `${o.numero} ${equipoDe(o)}`, fecha_compra: null, forma_pago: null,
        con_ticket: false, es_original_marca: false, que_probamos: null, que_pide: null, user_id: user?.id, fotos: [],
        que_pasa: `El cliente decidió no hacer la reparación de la orden ${o.numero} (${equipoDe(o)}). Motivo: ${motivo.trim()}. ` +
          `Dejó seña de ${plata(o.sena)} (${o.sena_forma_pago || "-"}) y el repuesto ya se había pedido (${o.repuesto_desc || "-"}). La seña no tiene devolución.`,
      });
      if (e2) toast.error(`La orden quedó como "No se hace", pero no se pudo crear el caso en Pendientes: cargalo a mano (${e2.message})`);
      else toast.success("Listo: la orden quedó como No se hace y el caso pasó a Pendientes");
    } else {
      toast.success("Listo: la orden pasó a Terminadas como No se hace");
    }
    setG(false); setAbierto(false);
    onListo();
  };
  if (!abierto) return <Button size="sm" variant="outline" className="w-fit border-destructive text-destructive" onClick={() => setAbierto(true)}>No se hace</Button>;
  return (
    <div className="rounded-md border-2 border-destructive p-3 space-y-2 text-sm">
      <div className="flex items-center justify-between"><b>El cliente no hace la reparación · Orden {o.numero}</b>
        <Button size="sm" variant="ghost" onClick={() => setAbierto(false)}><X className="w-4 h-4" /></Button></div>
      <Textarea rows={2} placeholder="Motivo. Ej: no aceptó el presupuesto" value={motivo} onChange={e => setMotivo(e.target.value)} />
      {Number(o.sena || 0) > 0 && <p><b>La seña de {plata(o.sena)} no tiene devolución.</b></p>}
      {aPendientes && <p className="text-destructive">Como dejó seña y el repuesto ya se pidió, el caso pasa a <b>Pendientes</b>.</p>}
      {o.repuesto_estado === "a_pedir" && <p className="text-muted-foreground">El repuesto todavía no se pidió: se cancela el pedido.</p>}
      <p className="text-muted-foreground">La orden pasa a Terminadas como "No se hace", para entregar el equipo cuando lo retiren. Al técnico le llega el aviso para devolverlo.</p>
      <Button variant="destructive" disabled={g} onClick={confirmar}>{g ? "Guardando..." : "Confirmar: no se hace"}</Button>
    </div>
  );
}

// Registrar una seña en una orden ya cargada (si había un repuesto sin pedir, pasa a Repuestos a pedir)
function RegistrarSena({ o, autor, onListo }: { o: any; autor: string; onListo: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const [monto, setMonto] = useState("");
  const [forma, setForma] = useState("");
  const [g, setG] = useState(false);
  const faltaSena = !!o.repuesto_desc && !!o.calidad && o.calidad !== "No lleva repuesto" && (o.repuesto_falta_sena || !o.repuesto_estado);
  const guardar = async () => {
    if (!(Number(monto) > 0)) return toast.error("Poné el monto de la seña");
    if (!forma) return toast.error("Elegí la forma de pago");
    setG(true);
    const { data, error } = await db.rpc("orden_registrar_sena", { p_id: o.id, p_monto: Number(monto), p_forma: forma, p_autor: autor });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success(data === "a_pedir" ? "Seña registrada: el repuesto pasó a Repuestos a pedir" : "Seña registrada");
    setAbierto(false); setMonto(""); setForma("");
    onListo();
  };
  return (
    <div className="space-y-2">
      {faltaSena && (
        <div className="rounded-md border-2 border-warning bg-warning/10 px-3 py-2 text-sm">
          <b>Falta la seña:</b> el repuesto todavía no se pidió. Cuando el cliente deje la seña, registrala acá.
        </div>
      )}
      {!abierto ? (
        <Button size="sm" variant={faltaSena ? "default" : "outline"} className="w-fit" onClick={() => setAbierto(true)}>Registrar seña</Button>
      ) : (
        <div className="rounded-md border-2 border-primary p-3 space-y-2 text-sm">
          <div className="flex items-center justify-between"><b>Registrar seña · Orden {o.numero}</b>
            <Button size="sm" variant="ghost" onClick={() => setAbierto(false)}><X className="w-4 h-4" /></Button></div>
          {o.sena ? <div className="text-muted-foreground">Ya dejó {plata(o.sena)} ({o.sena_forma_pago || "-"}): esta se suma.</div> : null}
          <div className="flex flex-wrap items-center gap-2">
            <span>Monto $</span>
            <Input className="w-32" inputMode="numeric" value={monto} onChange={e => setMonto(e.target.value.replace(/[^\d]/g, ""))} />
            <div className="w-44"><Elegir v={forma} on={setForma} opciones={FORMAS_PAGO} placeholder="Forma de pago" /></div>
          </div>
          <Button disabled={g} onClick={guardar}>{g ? "Guardando..." : "Guardar seña"}</Button>
        </div>
      )}
    </div>
  );
}

// Agregar un repuesto a una orden que ya está en taller (vuelve a "Repuestos a pedir")
function AgregarRepuesto({ o, autor, onListo }: { o: any; autor: string; onListo: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const [desc, setDesc] = useState("");
  const [calidad, setCalidad] = useState("");
  const [total, setTotal] = useState(o.presupuesto != null ? String(Math.round(o.presupuesto)) : "");
  const [sena, setSena] = useState("");
  const [forma, setForma] = useState("");
  const [g, setG] = useState(false);
  if (!abierto) return <Button size="sm" variant="outline" className="w-fit" onClick={() => setAbierto(true)}>+ Agregar repuesto</Button>;
  const guardar = async () => {
    if (!desc.trim()) return toast.error("Escribí qué repuesto es");
    if (!calidad) return toast.error("Elegí la calidad");
    if (!(Number(total) > 0)) return toast.error("Poné el presupuesto total nuevo");
    if (Number(sena) > 0 && !forma) return toast.error("Elegí la forma de pago de la seña");
    setG(true);
    const { error } = await db.rpc("orden_agregar_repuesto", {
      p_id: o.id, p_desc: desc, p_calidad: calidad, p_presupuesto: Number(total), p_autor: autor,
      p_sena: Number(sena) > 0 ? Number(sena) : null, p_sena_forma: Number(sena) > 0 ? forma : null,
    });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success(calidad === "No lleva repuesto" ? "Agregado"
      : Number(sena) > 0 ? "Agregado: pasó a Repuestos a pedir" : "Agregado. Sin seña el repuesto no se pide todavía");
    setAbierto(false); setDesc(""); setCalidad(""); setSena(""); setForma("");
    onListo();
  };
  return (
    <div className="rounded-md border-2 border-primary p-3 space-y-2 text-sm">
      <div className="flex items-center justify-between"><b>Agregar repuesto a la orden {o.numero}</b>
        <Button size="sm" variant="ghost" onClick={() => setAbierto(false)}><X className="w-4 h-4" /></Button></div>
      {o.repuesto_desc && <div className="text-muted-foreground">Ya tiene: {o.repuesto_desc}</div>}
      <div className="flex flex-wrap items-center gap-2">
        <Input className="flex-1 min-w-48" placeholder="Ej: flex de carga" value={desc} onChange={e => setDesc(e.target.value)} />
        <div className="w-44"><Elegir v={calidad} on={setCalidad} opciones={CALIDADES} placeholder="Calidad" /></div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span>Presupuesto total nuevo $</span>
        <Input className="w-36" inputMode="numeric" value={total} onChange={e => setTotal(e.target.value.replace(/[^\d]/g, ""))} />
        {o.presupuesto != null && <span className="text-xs text-muted-foreground">(antes {plata(o.presupuesto)})</span>}
      </div>
      {calidad !== "No lleva repuesto" && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span>Seña del repuesto nuevo $</span>
            <Input className="w-32" inputMode="numeric" value={sena} onChange={e => setSena(e.target.value.replace(/[^\d]/g, ""))} />
            <div className="w-44"><Elegir v={forma} on={setForma} opciones={FORMAS_PAGO} placeholder="Forma de pago" /></div>
          </div>
          <p className="text-xs text-muted-foreground">
            {o.sena ? `Ya dejó ${plata(o.sena)} de seña: esta se suma. ` : ""}Con seña, el repuesto pasa a Repuestos a pedir. Sin seña, queda anotado pero no se pide.
          </p>
        </>
      )}
      <Button disabled={g} onClick={guardar}>{g ? "Guardando..." : "Agregar"}</Button>
    </div>
  );
}

// Varios repuestos en una misma orden (ej: módulo + flex). Se guardan juntos en "Trabajo / repuesto".
type Rep = { desc: string; calidad: string };
const repVacio = (): Rep => ({ desc: "", calidad: "" });
function juntarRepuestos(rs: Rep[]) {
  const r = rs.filter(x => x.desc.trim() || x.calidad);
  if (r.length <= 1) return { repuesto_desc: (r[0]?.desc || "").trim(), calidad: r[0]?.calidad || "" };
  const calidades = [...new Set(r.map(x => x.calidad).filter(Boolean))];
  return {
    repuesto_desc: r.map(x => x.calidad && x.calidad !== "No lleva repuesto" ? `${x.desc.trim()} (${x.calidad})` : x.desc.trim()).join(" + "),
    calidad: calidades.length === 1 ? calidades[0] : calidades.every(c => c === "No lleva repuesto") ? "No lleva repuesto" : "Varios",
  };
}
const faltanRepuestos = (rs: Rep[]) => {
  const r = rs.filter(x => x.desc.trim() || x.calidad);
  if (r.length === 0) return ["qué se va a hacer / repuesto", "calidad del repuesto"];
  const f: string[] = [];
  if (r.some(x => !x.desc.trim())) f.push("qué repuesto es cada uno");
  if (r.some(x => !x.calidad)) f.push("calidad de cada repuesto");
  return f;
};
function EditorRepuestos({ reps, setReps }: { reps: Rep[]; setReps: (r: Rep[]) => void }) {
  const cambiar = (i: number, campo: keyof Rep, v: string) => setReps(reps.map((x, j) => (j === i ? { ...x, [campo]: v } : x)));
  return (
    <div className="sm:col-span-2 space-y-2">
      <Label>Qué se va a hacer / repuesto *</Label>
      {reps.map((x, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <Input className="flex-1 min-w-48" placeholder={i === 0 ? "Ej: cambio de módulo OLED A22" : "Ej: flex de carga"} value={x.desc}
            onChange={e => cambiar(i, "desc", e.target.value)} />
          <div className="w-44"><Elegir v={x.calidad} on={v => cambiar(i, "calidad", v)} opciones={CALIDADES} placeholder="Calidad" /></div>
          {reps.length > 1 && <Button type="button" size="icon" variant="ghost" onClick={() => setReps(reps.filter((_, j) => j !== i))} title="Quitar"><X className="w-4 h-4" /></Button>}
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" onClick={() => setReps([...reps, repVacio()])}>+ Agregar repuesto</Button>
    </div>
  );
}

function Fotos({ fotos, setFotos, texto }: { fotos: File[]; setFotos: (f: File[]) => void; texto: string }) {
  return (
    <div className="sm:col-span-2 space-y-2">
      <label className="flex items-center justify-center gap-2 border-2 border-dashed rounded-lg p-4 cursor-pointer hover:bg-muted text-sm">
        <Camera className="w-5 h-5" /> {texto}
        <input type="file" accept="image/*" multiple className="hidden"
          onChange={e => { setFotos([...fotos, ...Array.from(e.target.files || [])]); e.target.value = ""; }} />
      </label>
      {fotos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {fotos.map((f, i) => (
            <div key={i} className="relative">
              <img src={URL.createObjectURL(f)} alt="" className="w-20 h-20 object-cover rounded-md border" />
              <button type="button" onClick={() => setFotos(fotos.filter((_, j) => j !== i))}
                className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-0.5"><X className="w-3 h-3" /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Patrón de desbloqueo: grilla de 9 puntos, se tocan en orden
function Patron({ valor, onCambio }: { valor: string; onCambio: (v: string) => void }) {
  const seq = valor ? valor.split("-").map(Number) : [];
  const tocar = (n: number) => { if (!seq.includes(n)) onCambio([...seq, n].join("-")); };
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-3 w-36">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => {
          const orden = seq.indexOf(n);
          return (
            <button key={n} type="button" onClick={() => tocar(n)}
              className={`w-10 h-10 rounded-full border-2 text-sm font-bold ${orden >= 0 ? "bg-primary text-primary-foreground border-primary" : "border-muted-foreground/40"}`}>
              {orden >= 0 ? orden + 1 : ""}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span>{seq.length ? `Orden: ${seq.join(" → ")}` : "Tocá los puntos en el orden del patrón"}</span>
        {seq.length > 0 && <Button type="button" size="sm" variant="ghost" onClick={() => onCambio("")}>Borrar</Button>}
      </div>
    </div>
  );
}

function CargarClave({ ordenId, onListo }: { ordenId: number; onListo: () => void }) {
  const [pin, setPin] = useState("");
  const [patron, setPatron] = useState("");
  const [g, setG] = useState(false);
  const guardar = async () => {
    if (!pin.trim() && !patron) return toast.error("Cargá un PIN o un patrón");
    setG(true);
    const { error } = await db.rpc("orden_guardar_clave", { p_orden: ordenId, p_pin: pin, p_patron: patron });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success("Clave guardada (solo la ven el técnico y los encargados)");
    onListo();
  };
  return (
    <div className="space-y-3">
      <F label="PIN o contraseña"><Input value={pin} onChange={e => setPin(e.target.value)} placeholder="Ej: 1234" /></F>
      <F label="Patrón"><Patron valor={patron} onCambio={setPatron} /></F>
      <Button onClick={guardar} disabled={g}>Guardar clave</Button>
    </div>
  );
}

// ------------------------------------------------------------------
// Nueva orden
// ------------------------------------------------------------------
const VACIO = {
  sucursal_id: "", vendedor: "",
  cliente_nombre: "", cliente_telefono: "", cliente_direccion: "",
  equipo_tipo: "Celular", equipo_marca: "", equipo_modelo: "", equipo_serie: "",
  falla: "", ingreso_estado: "", accesorios: "",
  area: "", tipo_ingreso: "diagnostico", presupuesto: "", repuesto_desc: "", calidad: "", sena: "", sena_forma_pago: "",
};

function NuevaOrden({ ses, onCreada }: { ses: Ses; onCreada: () => void }) {
  const [reps, setReps] = useState<Rep[]>([repVacio()]);
  const { user } = useAuth();
  const [f, setF] = useState({ ...VACIO, sucursal_id: ses.sucursalId || "", vendedor: ses.gestor ? ses.nombre : leerVendedor() });
  const [check, setCheck] = useState<Record<string, boolean>>({});
  const [fotos, setFotos] = useState<File[]>([]);
  const [pin, setPin] = useState("");
  const [patron, setPatron] = useState("");
  const [locales, setLocales] = useState<Local[]>([]);
  const [clientes, setClientes] = useState<any[]>([]);
  const [g, setG] = useState(false);
  const [creada, setCreada] = useState<any>(null);
  useEffect(() => { cargarLocales().then(setLocales); }, []);
  const set = (k: keyof typeof VACIO, v: string) => setF(x => ({ ...x, [k]: v }));
  const esRep = f.tipo_ingreso === "reparacion";
  const gama = f.area === "soft" ? gamaSoft(f.equipo_marca, f.equipo_modelo) : null;
  // SOFT: el presupuesto se completa solo con el precio regular (si no escribieron otro)
  useEffect(() => {
    if (f.area !== "soft" || !gama || !esRep) return;
    const auto = String(SOFT_PRECIO[gama]);
    const otros = Object.values(SOFT_PRECIO).map(String);
    if (!f.presupuesto || otros.includes(String(aNumero(f.presupuesto) ?? ""))) {
      if (f.presupuesto !== auto) setF(x => ({ ...x, presupuesto: auto }));
    }
  }, [f.area, gama, esRep]);

  // Busca clientes de órdenes anteriores por teléfono o nombre
  const buscarCliente = async (t: string) => {
    const q = limpiar(t);
    if (q.length < 3) return setClientes([]);
    const { data } = await db.from("ordenes").select("cliente_nombre, cliente_telefono, cliente_direccion")
      .or(`cliente_telefono.ilike.%${q}%,cliente_nombre.ilike.%${q}%`).order("created_at", { ascending: false }).limit(20);
    const vistos = new Set<string>();
    setClientes((data || []).filter((c: any) => { const k = c.cliente_telefono; if (vistos.has(k)) return false; vistos.add(k); return true; }).slice(0, 5));
  };

  const guardar = async () => {
    const falta: string[] = [];
    const vacio = (v: string) => !v || !v.trim();
    if (!f.sucursal_id) falta.push("local");
    if (vacio(f.vendedor)) falta.push("vendedor");
    if (vacio(f.cliente_nombre)) falta.push("nombre del cliente");
    if (f.cliente_telefono.replace(/\D/g, "").length < 8) falta.push("teléfono");
    if (vacio(f.equipo_marca)) falta.push("marca");
    if (vacio(f.equipo_modelo)) falta.push("modelo");
    if (vacio(f.falla)) falta.push("falla");
    if (!f.area) falta.push("tipo de reparación (HARD, SOFT, PC o IPHONE)");
    if (fotos.length === 0) falta.push("al menos una foto de ingreso");
    if (esRep) {
      if (aNumero(f.presupuesto) == null) falta.push("presupuesto");
      falta.push(...faltanRepuestos(reps));
      if (aNumero(f.sena) && !f.sena_forma_pago) falta.push("forma de pago de la seña");
    }
    if (falta.length) return toast.error(`Falta completar: ${falta.join(", ")}`);
    setG(true);
    try {
      const rutas = await subirFotos(fotos, f.sucursal_id);
      const datos: any = {
        ...f,
        sucursal_id: Number(f.sucursal_id),
        vendedor: f.vendedor.trim(),
        user_id: user?.id,
        ingreso_checklist: check,
        fotos_ingreso: rutas,
        presupuesto: esRep ? aNumero(f.presupuesto) : null,
        repuesto_desc: esRep ? juntarRepuestos(reps).repuesto_desc : null,
        calidad: esRep ? juntarRepuestos(reps).calidad : null,
        sena: esRep ? aNumero(f.sena) : null,
        sena_forma_pago: esRep && aNumero(f.sena) ? f.sena_forma_pago : null,
      };
      Object.keys(datos).forEach(k => { if (datos[k] === "") datos[k] = null; });
      const { data, error } = await db.from("ordenes").insert(datos).select("*").single();
      if (error) throw new Error(error.message);
      if (pin.trim() || patron) {
        const r = await db.rpc("orden_guardar_clave", { p_orden: data.id, p_pin: pin, p_patron: patron });
        if (r.error) toast.error(`La orden se guardó, pero no la clave: ${r.error.message}`);
      }
      if (!ses.gestor) guardarVendedor(f.vendedor.trim());
      setCreada(data);
      onCreada();
    } catch (e: any) {
      toast.error(e.message || "No se pudo guardar la orden");
    } finally {
      setG(false);
    }
  };

  const otra = () => {
    setCreada(null); setFotos([]); setCheck({}); setPin(""); setPatron(""); setClientes([]);
    setF({ ...VACIO, sucursal_id: f.sucursal_id, vendedor: f.vendedor }); setReps([repVacio()]);
  };

  if (creada) {
    const local = nombreLocal(locales, creada.sucursal_id);
    return (
      <Card className="border-2 border-success">
        <CardContent className="p-6 space-y-4">
          <p className="text-2xl font-bold flex items-center gap-2"><CheckCircle2 className="w-6 h-6 text-success" />Orden {creada.numero}</p>
          <p>{creada.cliente_nombre} · {equipoDe(creada)}</p>
          {creada.area && <Badge variant="outline" className="text-sm">{AREA_TXT[creada.area]} · {AREA_DESTINO[creada.area]}</Badge>}
          {creada.repuesto_estado === "a_pedir" && <Badge className={REPUESTO_UI.a_pedir.c}>Pasó a Repuestos a pedir</Badge>}
          <p className="text-sm">Imprimí el ticket, hacé firmar al cliente y dale su copia.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" onClick={() => imprimirTicket(creada, local)}><Printer className="w-4 h-4 mr-1" />Imprimir ticket</Button>
            <Button variant="outline" onClick={otra}>Cargar otra orden</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader><CardTitle>Nueva orden</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {ses.gestor && (
          <F label="Local *">
            <Select value={f.sucursal_id} onValueChange={v => set("sucursal_id", v)}>
              <SelectTrigger><SelectValue placeholder="Elegí el local" /></SelectTrigger>
              <SelectContent>{locales.map(l => <SelectItem key={l.id} value={l.id}>{l.nombre}</SelectItem>)}</SelectContent>
            </Select>
          </F>
        )}
        <F label="Vendedor *"><Input value={f.vendedor} onChange={e => set("vendedor", e.target.value)} /></F>

        <Seccion titulo="Cliente" />
        <F label="Teléfono *">
          <Input inputMode="tel" placeholder="299 4 123456" value={f.cliente_telefono}
            onChange={e => { set("cliente_telefono", e.target.value); buscarCliente(e.target.value); }} />
        </F>
        <F label="Nombre y apellido *">
          <Input value={f.cliente_nombre} onChange={e => { set("cliente_nombre", e.target.value); buscarCliente(e.target.value); }} />
        </F>
        {clientes.length > 0 && (
          <div className="sm:col-span-2 space-y-1">
            <p className="text-xs text-muted-foreground">Clientes de órdenes anteriores (tocá para completar):</p>
            <div className="flex flex-wrap gap-2">
              {clientes.map(c => (
                <Button key={c.cliente_telefono} type="button" size="sm" variant="outline"
                  onClick={() => { setF(x => ({ ...x, cliente_nombre: c.cliente_nombre, cliente_telefono: c.cliente_telefono, cliente_direccion: c.cliente_direccion || "" })); setClientes([]); }}>
                  {c.cliente_nombre} · {c.cliente_telefono}
                </Button>
              ))}
            </div>
          </div>
        )}
        <F label="Dirección" full><Input value={f.cliente_direccion} onChange={e => set("cliente_direccion", e.target.value)} /></F>

        <Seccion titulo="Equipo" />
        <F label="Tipo *"><Elegir v={f.equipo_tipo} on={v => set("equipo_tipo", v)} opciones={TIPOS_EQUIPO} /></F>
        <F label="N° de serie"><Input value={f.equipo_serie} onChange={e => set("equipo_serie", e.target.value)} /></F>
        <F label="Marca *"><Input placeholder="Ej: Samsung" value={f.equipo_marca} onChange={e => set("equipo_marca", e.target.value)} /></F>
        <F label="Modelo *"><Input placeholder="Ej: A22" value={f.equipo_modelo} onChange={e => set("equipo_modelo", e.target.value)} /></F>
        <F label="Falla (lo que cuenta el cliente) *" full>
          <Textarea rows={2} value={f.falla} onChange={e => set("falla", e.target.value)} />
        </F>

        <div className="sm:col-span-2 space-y-1">
          <Label>Tipo de reparación *</Label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {AREAS.map(([v, l, d]) => (
              <button key={v} type="button" onClick={() => set("area", v)}
                className={`rounded-md border-2 p-2 text-left ${f.area === v ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
                <div className="font-bold">{l}</div>
                <div className={`text-xs ${f.area === v ? "" : "text-muted-foreground"}`}>{d}</div>
              </button>
            ))}
          </div>
          {f.area === "soft" && (f.equipo_marca || f.equipo_modelo) && (
            <p className={`text-sm rounded-md border p-2 ${gama ? "border-success bg-success/10" : "border-warning bg-warning/10"}`}>
              {gama
                ? <><b>{textoGama(gama)}</b>. {esRep ? "Ya se cargó en el presupuesto." : "Si es reparación, elegí \"Reparación con presupuesto\" y se carga solo."}</>
                : <><b>Este modelo no tiene precio regular.</b> Cargala "Para diagnóstico": el técnico la cotiza y administración te manda el presupuesto.</>}
            </p>
          )}
        </div>

        <Seccion titulo="Cómo ingresa" />
        <div className="sm:col-span-2 grid grid-cols-2 gap-2">
          {CHECK_INGRESO.map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 text-sm rounded-md border p-2">
              <Checkbox checked={!!check[k]} onCheckedChange={v => setCheck(c => ({ ...c, [k]: !!v }))} />{l}
            </label>
          ))}
        </div>
        <F label="Otros detalles de cómo ingresa" full>
          <Textarea rows={2} placeholder="Ej: rayón en la esquina superior, falta un tornillo" value={f.ingreso_estado} onChange={e => set("ingreso_estado", e.target.value)} />
        </F>
        <F label="Accesorios que deja" full>
          <Input placeholder="Ej: funda y cargador" value={f.accesorios} onChange={e => set("accesorios", e.target.value)} />
        </F>
        <div className="sm:col-span-2 space-y-1">
          <Label>Fotos de ingreso *</Label>
          <p className="text-sm text-muted-foreground">Frente, dorso y bordes, y cualquier marca.</p>
        </div>
        <Fotos fotos={fotos} setFotos={setFotos} texto="Sacar o elegir fotos" />

        <Seccion titulo="Diagnóstico o reparación" />
        <div className="sm:col-span-2 flex gap-2">
          <Button type="button" variant={!esRep ? "default" : "outline"} onClick={() => set("tipo_ingreso", "diagnostico")}>Para diagnóstico</Button>
          <Button type="button" variant={esRep ? "default" : "outline"} onClick={() => set("tipo_ingreso", "reparacion")}>Reparación con presupuesto</Button>
        </div>
        {esRep && (
          <>
            <EditorRepuestos reps={reps} setReps={setReps} />
            <F label="Presupuesto total *"><Input inputMode="decimal" placeholder="Ej: 85000" value={f.presupuesto} onChange={e => set("presupuesto", e.target.value)} /></F>
            <F label="Seña"><Input inputMode="decimal" placeholder="Ej: 42500" value={f.sena} onChange={e => set("sena", e.target.value)} /></F>
            <F label="Forma de pago de la seña"><Elegir v={f.sena_forma_pago} on={v => set("sena_forma_pago", v)} opciones={FORMAS_PAGO} /></F>
            {aNumero(f.sena) && juntarRepuestos(reps).calidad && juntarRepuestos(reps).calidad !== "No lleva repuesto" ? (
              <p className="sm:col-span-2 text-sm rounded-md border border-success bg-success/10 p-3">Con la seña, el repuesto pasa solo a la lista de <b>Repuestos a pedir</b>.</p>
            ) : null}
          </>
        )}

        <Seccion titulo="PIN o patrón (opcional)" />
        <p className="sm:col-span-2 text-sm text-muted-foreground">Solo lo ven el técnico y los encargados. No se imprime. Se puede cargar después.</p>
        <F label="PIN o contraseña"><Input value={pin} onChange={e => setPin(e.target.value)} /></F>
        <F label="Patrón"><Patron valor={patron} onCambio={setPatron} /></F>

        <div className="sm:col-span-2">
          <Button onClick={guardar} disabled={g} className="w-full h-11" size="lg">{g ? "Guardando..." : "Guardar orden"}</Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------------
// Listas
// ------------------------------------------------------------------
function ListaOrdenes({ ses, estado, recarga, onCambio }: { ses: Ses; estado: string; recarga: number; onCambio: () => void }) {
  const esNuevo = useEsNuevo("ordenes");
  const [lista, setLista] = useState<any[]>([]);
  const [locales, setLocales] = useState<Local[]>([]);
  const [texto, setTexto] = useState("");
  const [todos, setTodos] = useState(ses.gestor);
  const [area, setArea] = useState("");
  const [cargando, setCargando] = useState(false);
  const [abierta, setAbierta] = useState<any>(null);
  const [r, setR] = useState(0);
  useEffect(() => { cargarLocales().then(setLocales); }, []);

  useEffect(() => {
    setCargando(true);
    let q = db.from("ordenes").select("*").eq("estado", estado)
      .order(estado === "entregada" ? "entregada_at" : "created_at", { ascending: estado !== "en_taller" ? false : true }).limit(300);
    if (!todos && ses.sucursalId) q = q.eq("sucursal_id", ses.sucursalId);
    if (ses.filtroLocal) q = q.eq("sucursal_id", ses.filtroLocal);
    if (area) q = q.eq("area", area);
    const t = limpiar(texto);
    if (t) q = q.or(`numero.ilike.%${t}%,cliente_nombre.ilike.%${t}%,cliente_telefono.ilike.%${t}%,equipo_modelo.ilike.%${t}%,equipo_serie.ilike.%${t}%`);
    q.then(({ data, error }: any) => {
      if (error) toast.error(`No se pudieron leer las órdenes: ${error.message}`);
      setLista(data || []);
      setCargando(false);
    });
  }, [estado, texto, todos, area, recarga, r, ses.filtroLocal]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-56">
          <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
          <Input className="pl-9" placeholder="N° de orden, cliente, teléfono, modelo o serie" value={texto} onChange={e => setTexto(e.target.value)} />
        </div>
        {!ses.gestor && (
          <label className="flex items-center gap-2 text-sm"><Switch checked={todos} onCheckedChange={setTodos} />Todos los locales</label>
        )}
        <Button size="icon" variant="outline" onClick={() => setR(x => x + 1)}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      <div className="flex flex-wrap gap-1">
        {[["", "Todas"], ...AREAS.map(([v, l]) => [v, l])].map(([v, l]) => (
          <Button key={v} size="sm" variant={area === v ? "default" : "outline"} onClick={() => setArea(v)}>{l}</Button>
        ))}
      </div>
      {cargando && <p className="text-sm text-muted-foreground">Cargando...</p>}
      {!cargando && lista.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">No hay órdenes acá.</p>}
      {lista.map(o => (
        <Card key={o.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setAbierta(o)}>
          <CardContent className="p-3 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">{o.numero}</span>
              {o.area && <Badge className="bg-primary text-primary-foreground">{AREA_TXT[o.area]}</Badge>}
              {esNuevo(o.created_at, o.tecnico_actualizado_at, o.diagnostico_at) && <Badge className="bg-destructive text-destructive-foreground">Nuevo</Badge>}
              <span className="text-sm">{equipoDe(o)}</span>
              <Badge variant="outline">{o.tipo_ingreso === "reparacion" ? "Reparación" : "Diagnóstico"}</Badge>
              {o.repuesto_estado && o.estado === "en_taller" && <Badge className={REPUESTO_UI[o.repuesto_estado].c}>{REPUESTO_UI[o.repuesto_estado].l}</Badge>}
              {o.resultado === "sin_solucion" && <Badge className="bg-destructive text-destructive-foreground">{o.no_se_hace_at ? "No se hace" : "Sin solución"}</Badge>}
              {o.tiene_clave && <KeyRound className="w-4 h-4 text-muted-foreground" />}
              {o.estado === "en_taller" && o.tipo_ingreso === "diagnostico" && !o.confirmada && o.diagnostico_at && !tecTermino(o.tecnico_estado) && (
                <Badge className="bg-warning text-warning-foreground">Diagnóstico listo</Badge>
              )}
              {o.estado === "en_taller" && o.tecnico_estado && (
                <Badge className={tecTermino(o.tecnico_estado) ? "bg-success text-success-foreground" : o.tecnico_estado === "esperando_confirmacion" ? "bg-warning text-warning-foreground" : ""} variant={tecTermino(o.tecnico_estado) || o.tecnico_estado === "esperando_confirmacion" ? "default" : "outline"}>
                  Técnico: {tecTexto(o.tecnico_estado)}{tecTermino(o.tecnico_estado) ? " · revisar" : ""}
                </Badge>
              )}
            </div>
            <div className="text-sm"><b>{o.cliente_nombre}</b> · {o.cliente_telefono} · {nombreLocal(locales, o.sucursal_id)}</div>
            <div className="text-sm text-muted-foreground">{o.falla}</div>
            <div className="text-xs text-muted-foreground">
              Ingresó {fecha(o.created_at)}{o.terminada_at ? ` · Terminada ${fecha(o.terminada_at)}` : ""}{o.entregada_at ? ` · Entregada ${fecha(o.entregada_at)}` : ""}
            </div>
          </CardContent>
        </Card>
      ))}
      {abierta && (
        <DetalleOrden orden={abierta} ses={ses} local={nombreLocal(locales, abierta.sucursal_id)}
          onClose={() => setAbierta(null)} onCambio={() => { setAbierta(null); onCambio(); setR(x => x + 1); }} />
      )}
    </div>
  );
}

// Recorrido del repuesto: A pedir → Pedido → En camino al taller → Llegó al taller
function Recorrido({ o }: { o: any }) {
  const actual = PASOS_REPUESTO.findIndex(([v]) => v === o.repuesto_estado);
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs">
      {PASOS_REPUESTO.map(([v, l, campo], i) => (
        <div key={v} className="flex items-center gap-1">
          <div className={`rounded-full px-2 py-1 border ${i < actual ? "bg-success/15 border-success" : i === actual ? "bg-primary text-primary-foreground border-primary font-semibold" : "text-muted-foreground"}`}>
            {l}{i <= actual && o[campo] ? ` · ${fechaCorta(o[campo])}` : ""}
          </div>
          {i < PASOS_REPUESTO.length - 1 && <span className="text-muted-foreground">→</span>}
        </div>
      ))}
    </div>
  );
}

function Repuestos({ ses, recarga, onCambio }: { ses: Ses; recarga: number; onCambio: () => void }) {
  const [lista, setLista] = useState<any[]>([]);
  const [locales, setLocales] = useState<Local[]>([]);
  const [prov, setProv] = useState<Record<number, string>>({});
  const [verLlegados, setVerLlegados] = useState(false);
  const [r, setR] = useState(0);
  useEffect(() => { cargarLocales().then(setLocales); }, []);
  useEffect(() => {
    let q = db.from("ordenes").select("*")
      .in("repuesto_estado", verLlegados ? ["llego"] : ["a_pedir", "pedido", "en_camino"])
      .neq("estado", "entregada").order("confirmada_at", { ascending: !verLlegados }).limit(200);
    if (!ses.gestor && ses.sucursalId) q = q.eq("sucursal_id", ses.sucursalId);
    if (ses.filtroLocal) q = q.eq("sucursal_id", ses.filtroLocal);
    q.then(({ data, error }: any) => { if (error) toast.error(error.message); setLista(data || []); });
  }, [recarga, r, verLlegados, ses.filtroLocal]);
  const cambiar = async (o: any, estado: string) => {
    const { error } = await db.from("ordenes").update({ repuesto_estado: estado, repuesto_proveedor: prov[o.id] || o.repuesto_proveedor || null }).eq("id", o.id);
    if (error) return toast.error(error.message);
    toast.success(REPUESTO_UI[estado].l);
    setR(x => x + 1); onCambio();
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={!verLlegados ? "default" : "outline"} onClick={() => setVerLlegados(false)}>En curso</Button>
        <Button size="sm" variant={verLlegados ? "default" : "outline"} onClick={() => setVerLlegados(true)}>Llegaron al taller</Button>
        <Button size="icon" variant="outline" className="ml-auto" onClick={() => setR(x => x + 1)}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      {lista.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">No hay repuestos acá.</p>}
      {lista.map(o => (
        <Card key={o.id}>
          <CardContent className="p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">{o.numero}</span>
              <Badge className={REPUESTO_UI[o.repuesto_estado].c}>{REPUESTO_UI[o.repuesto_estado].l}</Badge>
              <span className="text-sm">{nombreLocal(locales, o.sucursal_id)}</span>
            </div>
            <div><b>{o.repuesto_desc || "—"}</b> · {o.calidad} · {equipoDe(o)}</div>
            {o.repuesto_estado === "a_pedir" && o.repuesto_agregado_at && <Badge className="bg-warning text-warning-foreground w-fit">Repuesto agregado {fecha(o.repuesto_agregado_at)}</Badge>}
            <Recorrido o={o} />
            <div className="text-sm text-muted-foreground">
              Seña {plata(o.sena)} · {o.cliente_nombre}{o.repuesto_proveedor ? ` · Proveedor: ${o.repuesto_proveedor}` : ""}
            </div>
            {ses.gestor && o.repuesto_estado !== "llego" && (
              <div className="flex flex-wrap gap-2 items-center">
                {o.repuesto_estado === "a_pedir" && (
                  <>
                    <Input className="w-48" placeholder="Proveedor (opcional)" value={prov[o.id] ?? ""} onChange={e => setProv(p => ({ ...p, [o.id]: e.target.value }))} />
                    <Button size="sm" onClick={() => cambiar(o, "pedido")}>Marcar pedido</Button>
                  </>
                )}
                {o.repuesto_estado === "pedido" && <Button size="sm" onClick={() => cambiar(o, "en_camino")}>En camino al taller</Button>}
                <Button size="sm" variant="outline" onClick={() => cambiar(o, "llego")}>Llegó al taller</Button>
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------
// Cambiar el área de una orden en taller (solo Nati)
// ------------------------------------------------------------------
function CambiarArea({ o, onCambio }: { o: any; onCambio: () => void }) {
  const { user } = useAuth();
  const [area, setArea] = useState<string>(o.area || "");
  const [g, setG] = useState(false);
  if ((user?.email || "").toLowerCase() !== "natimyphone@gmail.com") return null;
  const cambiar = async () => {
    if (!area || area === o.area) return;
    if (!confirm(`¿Pasar la orden ${o.numero} de ${AREA_TXT[o.area] || "sin área"} a ${AREA_TXT[area]}?\n\nLe va a llegar al técnico de ${AREA_TXT[area]} como orden nueva.`)) return;
    setG(true);
    const { error } = await db.rpc("orden_cambiar_area", { p_id: o.id, p_area: area });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success(`Orden pasada a ${AREA_TXT[area]}`);
    onCambio();
  };
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-dashed p-2 text-sm">
      <span className="text-muted-foreground">Área:</span>
      {AREAS.map(([v, t]) => (
        <button key={v} type="button" onClick={() => setArea(v)}
          className={`px-2.5 py-1 rounded-md border text-xs font-semibold ${area === v ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted"}`}>
          {t}
        </button>
      ))}
      {area !== (o.area || "") && <Button size="sm" disabled={g} onClick={cambiar}>{g ? "Cambiando..." : "Cambiar área"}</Button>}
    </div>
  );
}

// Detalle de una orden
// ------------------------------------------------------------------
function DetalleOrden({ orden, ses, local, onClose, onCambio }: { orden: any; ses: Ses; local: string; onClose: () => void; onCambio: () => void }) {
  const [o, setO] = useState(orden);
  const [eventos, setEventos] = useState<any[]>([]);
  const [urls, setUrls] = useState<string[]>([]);
  const [urlsTec, setUrlsTec] = useState<string[]>([]);
  const [pidiendo, setPidiendo] = useState(false);
  const [modo, setModo] = useState<"" | "confirmar" | "terminar" | "entregar" | "clave">("");
  const [diag, setDiag] = useState(orden.diagnostico || "");
  const [clave, setClave] = useState<any>(null);

  const leer = async () => {
    const { data } = await db.from("ordenes").select("*").eq("id", orden.id).single();
    if (data) setO(data);
    const ev = await db.from("ordenes_eventos").select("*").eq("orden_id", orden.id).order("created_at");
    setEventos(ev.data || []);
  };
  useEffect(() => { leer(); }, [orden.id]);
  useEffect(() => {
    const todas = [...(o.fotos_ingreso || []), ...(o.fotos_salida || [])];
    if (!todas.length) return;
    urlsFotos(todas).then(setUrls);
  }, [o.fotos_ingreso, o.fotos_salida]);
  useEffect(() => {
    if (!o.fotos_tecnico?.length) return;
    urlsFotos(o.fotos_tecnico).then(setUrlsTec);
  }, [o.fotos_tecnico]);

  const actualizar = async (cambios: any, ok: string) => {
    const { error } = await db.from("ordenes").update(cambios).eq("id", o.id);
    if (error) { toast.error(error.message); return false; }
    toast.success(ok);
    return true;
  };
  const verClave = async () => {
    const { data, error } = await db.rpc("orden_ver_clave", { p_orden: o.id });
    if (error) return toast.error(error.message);
    setClave(data?.[0] || { pin: null, patron: null });
  };
  const avisarCliente = () => {
    db.from("ordenes").update({ aviso_cliente_at: new Date().toISOString() }).eq("id", o.id)
      .then(({ error }: any) => {
        if (error) return;
        db.from("ordenes_eventos").insert({ orden_id: o.id, autor: ses.nombre, texto: "Se avisó al cliente que está para retirar" }).then(() => leer());
      });
    abrirWhatsApp(telWhatsApp(o.cliente_telefono),
      o.no_se_hace_at
        ? `Hola ${o.cliente_nombre}, te escribimos de MyPhone. Tu ${equipoDe(o)} (orden ${o.numero}) ya está para retirar en el local ${local}. Cualquier consulta, escribinos.`
        : o.resultado === "sin_solucion"
        ? `Hola ${o.cliente_nombre}, te escribimos de MyPhone. Tu ${equipoDe(o)} (orden ${o.numero}) ya está para retirar en el local ${local}. Lamentablemente no tuvo solución. Cualquier consulta, escribinos.`
        : `Hola ${o.cliente_nombre}, te escribimos de MyPhone. Tu ${equipoDe(o)} (orden ${o.numero}) ya está listo para retirar en el local ${local}. Acordate de traer el comprobante.`);
  };

  return (
    <Dialog open onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Orden {o.numero} · {equipoDe(o)}{o.area ? ` · ${AREA_TXT[o.area]}` : ""}</DialogTitle></DialogHeader>
        {o.estado === "en_taller" && <CambiarArea o={o} onCambio={() => { leer(); onCambio(); }} />}
        {(o.area === "pc" || o.area === "soft") && <PresupuestoPCLocal o={o} onCambio={leer} />}
        {o.estado === "en_taller" && (
          pidiendo ? (
            <div className="rounded-md border-2 border-primary p-3 space-y-2">
              <div className="flex items-center justify-between"><b>Pedir precio para esta orden</b>
                <Button size="sm" variant="ghost" onClick={() => setPidiendo(false)}><X className="w-4 h-4" /></Button></div>
              <FormPedido conTitulo={false} precarga={{ marca: o.equipo_marca || "", modelo: o.equipo_modelo || "", repuesto: "", orden: o.numero }}
                onPedido={() => { setPidiendo(false); leer(); }} />
            </div>
          ) : (
            <Button size="sm" variant="outline" className="w-fit" onClick={() => setPidiendo(true)}>Pedir precio de un repuesto</Button>
          )
        )}
        {o.estado === "en_taller" && <AgregarRepuesto o={o} autor={ses.nombre} onListo={() => { leer(); onCambio(); }} />}
        {o.estado === "en_taller" && <RegistrarSena o={o} autor={ses.nombre} onListo={() => { leer(); onCambio(); }} />}
        {o.estado === "en_taller" && <NoSeHace o={o} autor={ses.nombre} onListo={() => { leer(); onCambio(); }} />}
        {o.no_se_hace_at && <div className="rounded-md border border-destructive bg-destructive/5 px-3 py-2 text-sm"><b>No se hace</b> · {o.no_se_hace_motivo} · {fecha(o.no_se_hace_at)}</div>}
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <Badge>{o.estado === "en_taller" ? "En taller" : o.estado === "terminada" ? "Terminada" : "Entregada"}</Badge>
            <Badge variant="outline">{o.tipo_ingreso === "reparacion" ? "Reparación" : "Diagnóstico"}</Badge>
            {o.repuesto_estado && <Badge className={REPUESTO_UI[o.repuesto_estado].c}>{REPUESTO_UI[o.repuesto_estado].l}</Badge>}
            {o.resultado && <Badge className={o.resultado === "reparada" ? "bg-success text-success-foreground" : "bg-destructive text-destructive-foreground"}>{o.resultado === "reparada" ? "Reparada" : o.no_se_hace_at ? "No se hace" : "Sin solución"}</Badge>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            <Dato l="Local" v={local} /><Dato l="Vendedor" v={o.vendedor} />
            <Dato l="Cliente" v={o.cliente_nombre} /><Dato l="Teléfono" v={o.cliente_telefono} />
            {o.cliente_direccion && <Dato l="Dirección" v={o.cliente_direccion} />}
            <Dato l="Equipo" v={`${o.equipo_tipo} ${equipoDe(o)}`} />{o.equipo_serie && <Dato l="N° serie" v={o.equipo_serie} />}
            <Dato l="Ingresó" v={fecha(o.created_at)} />
            <Dato l="Accesorios" v={o.accesorios || "Ninguno"} />
            {o.presupuesto != null && <Dato l="Presupuesto" v={plata(o.presupuesto)} />}
            {o.repuesto_desc && <Dato l="Trabajo / repuesto" v={o.repuesto_desc} />}
            {o.calidad && <Dato l="Calidad" v={o.calidad} />}
            {o.sena && <Dato l="Seña" v={`${plata(o.sena)} · ${o.sena_forma_pago || "-"} · ${fechaCorta(o.sena_at)}`} />}
            {o.repuesto_proveedor && <Dato l="Proveedor" v={o.repuesto_proveedor} />}
            <Dato l="PIN / patrón" v={o.tiene_clave ? "Cargado" : "No"} />
          </div>
          {o.repuesto_estado && <Recorrido o={o} />}
          {o.aviso_cliente_at && <div className="text-sm"><b>Aviso al cliente:</b> {fecha(o.aviso_cliente_at)} (desde ahí corren los 30 días para retirar)</div>}
          <div><b>Falla:</b> {o.falla}</div>
          {(checklistTexto(o.ingreso_checklist) || o.ingreso_estado) && (
            <div><b>Cómo ingresó:</b> {[checklistTexto(o.ingreso_checklist), o.ingreso_estado].filter(Boolean).join(". ")}</div>
          )}
          {o.estado !== "en_taller" && (
            <div className="rounded-md border p-2 space-y-1">
              {o.taller && <div><b>Taller:</b> {o.taller}</div>}
              {o.trabajo_realizado && <div><b>Qué se le hizo:</b> {o.trabajo_realizado}</div>}
              {o.informe && <div><b>Informe:</b> {o.informe}</div>}
              {o.costo_final != null && <div><b>Costo final:</b> {plata(o.costo_final)}</div>}
            </div>
          )}
          {o.estado === "entregada" && (
            <div className="rounded-md border p-2 space-y-1">
              <div><b>Retiró:</b> {o.retira_nombre}{o.retira_dni ? ` · DNI ${o.retira_dni}` : ""} · {fecha(o.entregada_at)} · entregó {o.entregada_por}</div>
              <div><b>Saldo:</b> {plata(o.saldo)}{o.saldo_forma_pago ? ` · ${o.saldo_forma_pago}` : ""}</div>
              <div><b>Probado:</b> {FUNCIONES.filter(([k]) => o.prueba_funciones?.[k]).map(([, l]) => l).join(", ") || "—"}{o.prueba_obs ? ` · ${o.prueba_obs}` : ""}</div>
            </div>
          )}
          {urls.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {urls.map(u => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" className="w-20 h-20 object-cover rounded-md border" /></a>)}
            </div>
          )}

          {urlsTec.length > 0 && (
            <div className="space-y-1">
              <div className="font-semibold">Fotos del técnico (cómo quedó)</div>
              <div className="flex flex-wrap gap-2">
                {urlsTec.map(u => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" className="w-20 h-20 object-cover rounded-md border" /></a>)}
              </div>
            </div>
          )}

          {clave && (
            <div className="rounded-md border border-warning p-2">
              <b>PIN:</b> {clave.pin || "—"} · <b>Patrón:</b> {clave.patron ? clave.patron.split("-").join(" → ") : "—"}
            </div>
          )}

          {o.estado === "en_taller" && o.tecnico_estado && (
            <div className={`rounded-md border-2 p-2 ${tecTermino(o.tecnico_estado) ? "border-success bg-success/10" : o.tecnico_estado === "esperando_confirmacion" ? "border-warning bg-warning/10" : ""}`}>
              <b>Técnico:</b> {tecTexto(o.tecnico_estado)}{o.tecnico_nombre ? ` (${o.tecnico_nombre})` : ""} · {fecha(o.tecnico_actualizado_at)}
              {tecTermino(o.tecnico_estado) && <div className="text-sm">Probá el equipo y tocá <b>Terminar</b> para pasarla a Terminadas.</div>}
              {o.diagnostico && !o.confirmada && o.tipo_ingreso === "diagnostico" && <div className="text-sm"><b>Diagnóstico:</b> {o.diagnostico}. Pasale el presupuesto al cliente; si acepta, tocá <b>Cliente confirmó la reparación</b>.</div>}
            </div>
          )}

          {o.estado === "en_taller" && (
            <div className="space-y-2">
              <F label="Diagnóstico / notas del técnico">
                <Textarea rows={2} value={diag} onChange={e => setDiag(e.target.value)} />
              </F>
              {diag !== (o.diagnostico || "") && (
                <Button size="sm" variant="outline" onClick={async () => { if (await actualizar({ diagnostico: diag }, "Diagnóstico guardado")) leer(); }}>Guardar diagnóstico</Button>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => imprimirTicket(o, local)}><Printer className="w-4 h-4 mr-1" />Imprimir ticket</Button>
            {o.estado === "en_taller" && (
              <>
                <Button size="sm" variant="outline" onClick={() => setModo("clave")}><KeyRound className="w-4 h-4 mr-1" />{o.tiene_clave ? "Cambiar PIN / patrón" : "Cargar PIN / patrón"}</Button>
                {!o.tecnico_estado && !o.area && (
                  <Button size="sm" variant="secondary" onClick={async () => {
                    const { error } = await db.rpc("orden_enviar_tecnico", { p_id: o.id });
                    if (error) return toast.error(error.message);
                    toast.success("Enviada al técnico"); leer();
                  }}>Enviar al técnico</Button>
                )}
                {!o.confirmada && <Button size="sm" onClick={() => setModo("confirmar")}>Cliente confirmó la reparación</Button>}
                <Button size="sm" onClick={() => setModo("terminar")}>Terminar</Button>
              </>
            )}
            {o.estado === "terminada" && (
              <>
                <Button size="sm" variant="secondary" onClick={avisarCliente}><MessageCircle className="w-4 h-4 mr-1" />Avisar al cliente</Button>
                <Button size="sm" onClick={() => setModo("entregar")}>Entregar</Button>
                {ses.gestor && <Button size="sm" variant="ghost" onClick={async () => { if (await actualizar({ estado: "en_taller" }, "Volvió a taller")) onCambio(); }}>Volver a taller</Button>}
              </>
            )}
            {o.estado === "entregada" && (
              <Button size="sm" variant="secondary" onClick={() => window.location.assign(`/app/reclamos?orden=${o.id}`)}>Reingreso</Button>
            )}
            {ses.gestor && o.tiene_clave && !clave && <Button size="sm" variant="ghost" onClick={verClave}>Ver PIN / patrón</Button>}
          </div>

          {modo === "clave" && <Card><CardContent className="p-3"><CargarClave ordenId={o.id} onListo={() => { setModo(""); leer(); }} /></CardContent></Card>}
          {modo === "confirmar" && <Confirmar o={o} onListo={() => { setModo(""); leer(); }} actualizar={actualizar} />}
          {modo === "terminar" && <Terminar o={o} onListo={onCambio} actualizar={actualizar} />}
          {modo === "entregar" && <Entregar o={o} ses={ses} onListo={onCambio} actualizar={actualizar} />}

          <div>
            <h3 className="font-semibold mt-2">Historial</h3>
            {eventos.map(e => <div key={e.id} className="text-xs text-muted-foreground">{fecha(e.created_at)} · {e.autor}: {e.texto}</div>)}
          </div>
          {ses.esAdmin && <BotonBorrar texto={`la orden ${o.numero}`} rpc="ordenes_borrar" id={o.id} onBorrado={() => { onClose(); onCambio(); }} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}

type Act = (cambios: any, ok: string) => Promise<boolean>;

function Confirmar({ o, onListo, actualizar }: { o: any; onListo: () => void; actualizar: Act }) {
  const [c, setC] = useState({ presupuesto: o.presupuesto != null ? String(o.presupuesto) : "", sena: "", sena_forma_pago: "" });
  const [reps, setReps] = useState<Rep[]>([{ desc: o.repuesto_desc || "", calidad: o.calidad && o.calidad !== "Varios" ? o.calidad : "" }]);
  const ok = async () => {
    const falta: string[] = [];
    if (aNumero(c.presupuesto) == null) falta.push("presupuesto");
    falta.push(...faltanRepuestos(reps));
    if (aNumero(c.sena) && !c.sena_forma_pago) falta.push("forma de pago de la seña");
    if (falta.length) return toast.error(`Falta completar: ${falta.join(", ")}`);
    const cambios: any = {
      confirmada: true, tipo_ingreso: "reparacion", presupuesto: aNumero(c.presupuesto), ...juntarRepuestos(reps),
    };
    if (aNumero(c.sena)) { cambios.sena = aNumero(c.sena); cambios.sena_forma_pago = c.sena_forma_pago; }
    if (await actualizar(cambios, "Reparación confirmada")) onListo();
  };
  return (
    <Card><CardContent className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
      <EditorRepuestos reps={reps} setReps={setReps} />
      <F label="Presupuesto total *"><Input inputMode="decimal" value={c.presupuesto} onChange={e => setC({ ...c, presupuesto: e.target.value })} /></F>
      <F label="Seña"><Input inputMode="decimal" value={c.sena} onChange={e => setC({ ...c, sena: e.target.value })} /></F>
      <F label="Forma de pago"><Elegir v={c.sena_forma_pago} on={v => setC({ ...c, sena_forma_pago: v })} opciones={FORMAS_PAGO} /></F>
      <p className="sm:col-span-2 text-sm text-muted-foreground">Si lleva repuesto, pasa a la lista de Repuestos a pedir.</p>
      <div className="sm:col-span-2"><Button onClick={ok}>Confirmar reparación</Button></div>
    </CardContent></Card>
  );
}

function Terminar({ o, onListo, actualizar }: { o: any; onListo: () => void; actualizar: Act }) {
  const [t, setT] = useState({
    resultado: o.tecnico_estado === "terminado" ? "reparada" : o.tecnico_estado === "sin_solucion" ? "sin_solucion" : "",
    taller: o.taller || o.tecnico_nombre || "",
    trabajo_realizado: o.trabajo_realizado || o.diagnostico || o.repuesto_desc || "",
    informe: "",
    costo_final: o.presupuesto != null ? String(o.presupuesto) : "",
  });
  const ok = async () => {
    const falta: string[] = [];
    if (!t.resultado) falta.push("si se reparó o no");
    if (!t.taller.trim()) falta.push("taller");
    if (t.resultado === "reparada" && !t.trabajo_realizado.trim()) falta.push("qué se le hizo");
    if (!t.informe.trim()) falta.push("informe para el cliente");
    if (falta.length) return toast.error(`Falta completar: ${falta.join(", ")}`);
    if (await actualizar({ estado: "terminada", resultado: t.resultado, taller: t.taller.trim(), trabajo_realizado: t.trabajo_realizado.trim() || null,
      informe: t.informe.trim(), costo_final: aNumero(t.costo_final) }, "Orden terminada")) onListo();
  };
  return (
    <Card><CardContent className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div className="sm:col-span-2 flex gap-2">
        <Button type="button" variant={t.resultado === "reparada" ? "default" : "outline"} onClick={() => setT({ ...t, resultado: "reparada" })}>Reparada</Button>
        <Button type="button" variant={t.resultado === "sin_solucion" ? "destructive" : "outline"} onClick={() => setT({ ...t, resultado: "sin_solucion" })}>Sin solución</Button>
      </div>
      <F label="Taller *"><Input placeholder="Ej: Lucas, Illia, Tana" value={t.taller} onChange={e => setT({ ...t, taller: e.target.value })} /></F>
      <F label="Costo final"><Input inputMode="decimal" value={t.costo_final} onChange={e => setT({ ...t, costo_final: e.target.value })} /></F>
      <F label={`Qué se le hizo (todo lo que hizo el taller)${t.resultado === "reparada" ? " *" : ""}`} full>
        <Textarea rows={2} value={t.trabajo_realizado} onChange={e => setT({ ...t, trabajo_realizado: e.target.value })} />
      </F>
      <F label="Informe para el cliente *" full>
        <Textarea rows={2} placeholder={t.resultado === "sin_solucion" ? "Ej: la placa no tiene arreglo" : "Ej: sale ok, se probó carga y pantalla"} value={t.informe} onChange={e => setT({ ...t, informe: e.target.value })} />
      </F>
      <div className="sm:col-span-2"><Button onClick={ok}>Pasar a Terminadas</Button></div>
    </CardContent></Card>
  );
}

function Entregar({ o, ses, onListo, actualizar }: { o: any; ses: Ses; onListo: () => void; actualizar: Act }) {
  const total = o.costo_final ?? o.presupuesto;
  const saldoSugerido = total != null ? Math.max(0, Number(total) - Number(o.sena || 0)) : "";
  const [e, setE] = useState({ saldo: String(saldoSugerido), saldo_forma_pago: "", retira_nombre: o.cliente_nombre || "", retira_dni: "", prueba_obs: "" });
  const [pruebas, setPruebas] = useState<Record<string, boolean>>({});
  const [conCliente, setConCliente] = useState(false);
  const [fotos, setFotos] = useState<File[]>([]);
  const [g, setG] = useState(false);
  // Si no se reparó (sin solución / no se hace) no se pide la prueba de funciones
  const noSale = o.resultado === "sin_solucion";
  const ok = async () => {
    const falta: string[] = [];
    if (fotos.length === 0) falta.push("fotos de salida");
    if (!noSale && !Object.values(pruebas).some(Boolean)) falta.push("prueba de funciones");
    if (!noSale && !conCliente) falta.push("confirmar que se probó con el cliente");
    if ((aNumero(e.saldo) || 0) > 0 && !e.saldo_forma_pago) falta.push("forma de pago del saldo");
    if (!e.retira_nombre.trim()) falta.push("quién retira");
    if (!e.retira_dni.trim()) falta.push("DNI de quien retira");
    if (falta.length) return toast.error(`Falta completar: ${falta.join(", ")}`);
    setG(true);
    try {
      const rutas = await subirFotos(fotos, `${o.sucursal_id}/salida`);
      if (await actualizar({ estado: "entregada", fotos_salida: rutas, prueba_funciones: pruebas, prueba_obs: e.prueba_obs.trim() || null,
        saldo: aNumero(e.saldo), saldo_forma_pago: e.saldo_forma_pago || null, retira_nombre: e.retira_nombre.trim(), retira_dni: e.retira_dni.trim(),
        entregada_por: ses.gestor ? ses.nombre : (leerVendedor() || ses.nombre) }, "Orden entregada")) onListo();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setG(false);
    }
  };
  return (
    <Card><CardContent className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
      {noSale ? (
        <p className="sm:col-span-2 rounded-md border border-destructive/40 bg-destructive/5 p-2 text-sm">
          El equipo sale <b>{o.no_se_hace_at ? "sin hacer (no se hace)" : "sin solución"}</b>: no hace falta la prueba de funciones.
        </p>
      ) : (<>
      <div className="sm:col-span-2 space-y-1">
        <Label>Prueba de funciones con el cliente *</Label>
        <div className="grid grid-cols-2 gap-2">
          {FUNCIONES.map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 text-sm rounded-md border p-2">
              <Checkbox checked={!!pruebas[k]} onCheckedChange={v => setPruebas(p => ({ ...p, [k]: !!v }))} />{l} OK
            </label>
          ))}
        </div>
      </div>
      <label className="sm:col-span-2 flex items-center gap-2 text-sm font-medium">
        <Checkbox checked={conCliente} onCheckedChange={v => setConCliente(!!v)} />Probé el equipo delante del cliente
      </label>
      </>)}
      <F label={noSale ? "Observaciones (opcional)" : "Observaciones de la prueba"} full><Input value={e.prueba_obs} onChange={x => setE({ ...e, prueba_obs: x.target.value })} /></F>
      <div className="sm:col-span-2"><Label>Fotos de salida *</Label></div>
      <Fotos fotos={fotos} setFotos={setFotos} texto="Sacar fotos de cómo sale" />
      <F label={`Saldo${o.sena ? ` (seña ${plata(o.sena)})` : ""}`}><Input inputMode="decimal" value={e.saldo} onChange={x => setE({ ...e, saldo: x.target.value })} /></F>
      <F label="Forma de pago del saldo"><Elegir v={e.saldo_forma_pago} on={v => setE({ ...e, saldo_forma_pago: v })} opciones={FORMAS_PAGO} /></F>
      <F label="Quién retira *"><Input value={e.retira_nombre} onChange={x => setE({ ...e, retira_nombre: x.target.value })} /></F>
      <F label="DNI *"><Input inputMode="numeric" value={e.retira_dni} onChange={x => setE({ ...e, retira_dni: x.target.value })} /></F>
      <p className="sm:col-span-2 text-sm text-muted-foreground">Pedile el comprobante y que firme el retiro en el ticket.</p>
      <div className="sm:col-span-2"><Button onClick={ok} disabled={g}>{g ? "Guardando..." : "Entregar"}</Button></div>
    </CardContent></Card>
  );
}

// ------------------------------------------------------------------
// Pantalla del técnico
// ------------------------------------------------------------------
function PatronVer({ patron }: { patron: string }) {
  const seq = patron.split("-").map(Number);
  return (
    <div className="grid grid-cols-3 gap-1.5 w-24">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => {
        const i = seq.indexOf(n);
        return (
          <div key={n} className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-xs font-bold ${i >= 0 ? "bg-primary text-primary-foreground border-primary" : "border-muted-foreground/30"}`}>
            {i >= 0 ? i + 1 : ""}
          </div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------
// Pantalla del técnico
// ------------------------------------------------------------------
const WHATSAPP_LIQUIDACION = "5492984393240"; // Natalia
const CLAVE_PRECIOS = "liquidacion_precios";
const leerPrecios = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(CLAVE_PRECIOS) || "{}"); } catch { return {}; } };
const guardarPrecios = (p: Record<string, string>) => { try { localStorage.setItem(CLAVE_PRECIOS, JSON.stringify(p)); } catch { /* sin almacenamiento */ } };
const diaLocal = (iso: string) => { const d = new Date(iso); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
function lunesActual() { const h = new Date(); const d = new Date(h.getFullYear(), h.getMonth(), h.getDate()); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }
// Se envía el sábado o el domingo; antes, solo si quedó algo de semanas anteriores
const puedeEnviarLiquidacion = (pend: any[]) => {
  const dia = new Date().getDay();
  return pend.length > 0 && (dia === 6 || dia === 0 || pend.some(p => diaLocal(p.terminado_at) < lunesActual()));
};

// Horas en taller sin contar los domingos
function horasHabiles(desde: string, hasta = new Date()) {
  let t = new Date(desde).getTime();
  const fin = hasta.getTime();
  let horas = 0;
  while (t < fin) {
    const d = new Date(t);
    const finDia = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const tramo = Math.min(finDia, fin) - t;
    if (d.getDay() !== 0) horas += tramo / 3600000;
    t += tramo;
  }
  return horas;
}
// Alerta: el técnico todavía no mandó el diagnóstico (1 día hábil amarillo, 2 rojo)
function alertaTaller(o: any): "" | "amarillo" | "rojo" {
  if (o.estado !== "en_taller" || o.tecnico_estado !== "ingresado" || o.diagnostico || !o.tecnico_asignada_at) return "";
  const h = horasHabiles(o.tecnico_asignada_at);
  return h >= 48 ? "rojo" : h >= 24 ? "amarillo" : "";
}

function PantallaTecnico({ admin = false, soft = false }: { admin?: boolean; soft?: boolean }) {
  const conLiquidacion = !admin && !soft;
  const [localSel, setLocalSel] = useState("");
  const [ver, setVer] = useState<"ingresado" | "repuesto" | "terminado" | "liquidacion">("ingresado");
  const [todas, setTodas] = useState<any[]>([]);
  const [pendLiq, setPendLiq] = useState<any[]>([]);
  const [buscar, setBuscar] = useState("");
  const [cargando, setCargando] = useState(false);
  const [r, setR] = useState(0);
  useEffect(() => {
    setCargando(true);
    db.rpc("tecnico_mis_ordenes").then(({ data, error }: any) => {
      if (error) toast.error(error.message);
      setTodas(data || []);
      setCargando(false);
    });
    if (conLiquidacion) db.rpc("tecnico_liquidacion_pendiente").then(({ data }: any) => setPendLiq(data || []));
  }, [r]);
  const grupo = (o: any) => tecTermino(o.tecnico_estado) ? "terminado" : esperaRepuesto(o) ? "repuesto" : "ingresado";
  const q = buscar.trim().toLowerCase();
  const peso = (o: any) => ({ rojo: 0, amarillo: 1, "": 2 })[alertaTaller(o)];
  const lista = todas
    .filter(o => esDelLocal(o, localSel))
    .filter(o => grupo(o) === ver)
    .sort((a, b) => ver === "ingresado" ? peso(a) - peso(b) || String(a.tecnico_asignada_at).localeCompare(String(b.tecnico_asignada_at)) : 0)
    .filter(o => ver !== "terminado" || !q || [o.numero, o.equipo_marca, o.equipo_modelo, o.local].join(" ").toLowerCase().includes(q));
  const cuenta = (g: string) => todas.filter(o => esDelLocal(o, localSel) && grupo(o) === g && (g !== "terminado" || o.estado === "en_taller")).length;
  const avisoLiquidacion = conLiquidacion && puedeEnviarLiquidacion(pendLiq) && ver !== "liquidacion";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {admin
          ? <p className="text-sm text-muted-foreground">Órdenes IPHONE: cargá el diagnóstico y marcá Terminado o Sin solución, igual que el técnico.</p>
          : <h1 className="text-2xl font-bold">{soft ? "Taller SOFT" : "Taller"}</h1>}
        <Button size="icon" variant="outline" onClick={() => setR(x => x + 1)}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      {avisoLiquidacion && (
        <button type="button" onClick={() => setVer("liquidacion")}
          className="w-full rounded-lg border-2 border-primary bg-primary/10 p-3 text-left">
          <div className="font-semibold">Liquidación de la semana</div>
          <div className="text-sm">Tenés {pendLiq.length} reparación(es) para liquidar. Tocá acá para cargar los precios y enviarla.</div>
        </button>
      )}
      {ver !== "liquidacion" && <PestanasTaller ordenes={todas} valor={localSel} onCambio={setLocalSel} />}
      <Tabs value={ver} onValueChange={v => setVer(v as any)}>
        <TabsList className={`grid w-full h-auto gap-1 grid-cols-2 ${conLiquidacion ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
          <TabsTrigger value="ingresado">
            Ingresado ({cuenta("ingresado")})
            {todas.some(o => alertaTaller(o) === "rojo") ? <span className="ml-1 w-2 h-2 rounded-full bg-destructive inline-block" />
              : todas.some(o => alertaTaller(o) === "amarillo") ? <span className="ml-1 w-2 h-2 rounded-full bg-warning inline-block" /> : null}
          </TabsTrigger>
          <TabsTrigger value="repuesto">Esperando repuesto ({cuenta("repuesto")})</TabsTrigger>
          <TabsTrigger value="terminado">Terminados</TabsTrigger>
          {conLiquidacion && <TabsTrigger value="liquidacion">Liquidación</TabsTrigger>}
        </TabsList>
      </Tabs>
      {ver === "liquidacion" ? <LiquidacionTecnico onCambio={() => setR(x => x + 1)} /> : (
        <>
          {ver === "terminado" && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Tu historial de reparaciones terminadas. Las que siguen en el taller las revisa el local.</p>
              <div className="relative max-w-sm">
                <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input className="pl-8" placeholder="Buscar por N° de orden o equipo" value={buscar} onChange={e => setBuscar(e.target.value)} />
              </div>
            </div>
          )}
          {cargando && <p className="text-sm text-muted-foreground">Cargando...</p>}
          {!cargando && lista.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">No hay órdenes acá.</p>}
          {lista.map(o => <OrdenTecnico key={o.id} o={o} onCambio={() => setR(x => x + 1)} />)}
        </>
      )}
    </div>
  );
}

// El técnico entra a su taller según su área (Rigo: HARD · Ariel: PC · técnico SOFT)
function TallerSegunArea() {
  const [area, setArea] = useState<string | null>(null);
  useEffect(() => { db.rpc("tec_mi_area").then(({ data }: any) => setArea(data || "hard")); }, []);
  if (area === null) return <p className="text-muted-foreground">Cargando...</p>;
  return area === "pc" ? <PantallaPC /> : area === "soft" ? <PantallaTecnico soft /> : <PantallaTecnico />;
}

// ------------------------------------------------------------------
// Taller PC (Ariel)
// ------------------------------------------------------------------
function PantallaPC() {
  const [localSel, setLocalSel] = useState("");
  const [ver, setVer] = useState<"diagnosticar" | "esperando" | "confirmadas" | "terminados">("diagnosticar");
  const [todas, setTodas] = useState<any[]>([]);
  const [buscar, setBuscar] = useState("");
  const [cargando, setCargando] = useState(false);
  const [r, setR] = useState(0);
  useEffect(() => {
    setCargando(true);
    db.rpc("pc_mis_ordenes").then(({ data, error }: any) => {
      if (error) toast.error(error.message);
      setTodas(data || []);
      setCargando(false);
    });
  }, [r]);
  const grupo = (o: any) => tecTermino(o.tecnico_estado) ? "terminados" : !o.pc_enviado_at ? "diagnosticar" : !o.pc_respuesta ? "esperando" : "confirmadas";
  const q = buscar.trim().toLowerCase();
  const lista = todas.filter(o => esDelLocal(o, localSel)).filter(o => grupo(o) === ver)
    .filter(o => ver !== "terminados" || !q || [o.numero, o.equipo_marca, o.equipo_modelo, o.local].join(" ").toLowerCase().includes(q));
  const cuenta = (g: string) => todas.filter(o => esDelLocal(o, localSel) && grupo(o) === g).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Taller PC</h1>
        <Button size="icon" variant="outline" onClick={() => setR(x => x + 1)}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      <PestanasTaller ordenes={todas} valor={localSel} onCambio={setLocalSel} />
      <Tabs value={ver} onValueChange={v => setVer(v as any)}>
        <TabsList className="grid w-full h-auto gap-1 grid-cols-2 sm:grid-cols-4">
          <TabsTrigger value="diagnosticar">Para diagnosticar ({cuenta("diagnosticar")})</TabsTrigger>
          <TabsTrigger value="esperando">Esperando cliente ({cuenta("esperando")})</TabsTrigger>
          <TabsTrigger value="confirmadas">Respondidas ({cuenta("confirmadas")})</TabsTrigger>
          <TabsTrigger value="terminados">Terminados</TabsTrigger>
        </TabsList>
      </Tabs>
      {ver === "terminados" && (
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
          <Input className="pl-8" placeholder="Buscar por N° de orden o equipo" value={buscar} onChange={e => setBuscar(e.target.value)} />
        </div>
      )}
      {cargando && <p className="text-sm text-muted-foreground">Cargando...</p>}
      {!cargando && lista.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">No hay órdenes acá.</p>}
      {lista.map(o => <OrdenPC key={o.id} o={o} onCambio={() => setR(x => x + 1)} />)}
    </div>
  );
}

function OrdenPC({ o, onCambio }: { o: any; onCambio: () => void }) {
  const [diag, setDiag] = useState<string>(o.diagnostico || "");
  const [rep, setRep] = useState<string>(o.pc_repuesto || "");
  const [mo, setMo] = useState<string>(o.pc_mano_obra != null ? String(Math.round(o.pc_mano_obra)) : "");
  const [editar, setEditar] = useState(!o.pc_enviado_at);
  const [g, setG] = useState(false);
  const terminada = tecTermino(o.tecnico_estado);
  const enTaller = o.estado === "en_taller";
  const enviar = async () => {
    if (!diag.trim()) return toast.error("Escribí el diagnóstico");
    if (mo === "") return toast.error("Poné el precio de tu mano de obra");
    setG(true);
    const { error } = await db.rpc("pc_enviar", { p_id: o.id, p_diagnostico: diag, p_repuesto: rep, p_mano_obra: Number(mo) });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success("Enviado a administración");
    onCambio();
  };
  const estado = async (e: string, ok: string) => {
    setG(true);
    const { error } = await db.rpc("pc_estado", { p_id: o.id, p_estado: e });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success(ok);
    onCambio();
  };
  return (
    <Card className={o.pc_respuesta === "acepto" && !terminada ? "border-2 border-success" : o.pc_respuesta === "no_acepto" && !terminada ? "border-2 border-destructive" : ""}>
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xl font-bold">{o.numero}</span>
          <Badge variant="outline">{o.local}</Badge>
          {terminada && <Badge className={o.tecnico_estado === "terminado" ? "bg-success text-success-foreground" : "bg-destructive text-destructive-foreground"}>{tecTexto(o.tecnico_estado)}</Badge>}
          {terminada && <Badge variant="outline">{enTaller ? "Esperando revisión del local" : o.estado === "terminada" ? "Revisada por el local" : "Entregada"}</Badge>}
        </div>
        <div className="text-lg font-semibold">{o.equipo_tipo} {[o.equipo_marca, o.equipo_modelo].filter(Boolean).join(" ")}</div>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 text-sm">
          <div className="space-y-1">
            <div><b>Falla:</b> {o.falla}</div>
            {!terminada && (checklistTexto(o.ingreso_checklist) || o.ingreso) && <div><b>Cómo ingresó:</b> {[checklistTexto(o.ingreso_checklist), o.ingreso].filter(Boolean).join(". ")}</div>}
            {!terminada && o.accesorios && <div><b>Accesorios:</b> {o.accesorios}</div>}
            {o.equipo_serie && <div><b>N° serie:</b> {o.equipo_serie}</div>}
            <div className="text-xs text-muted-foreground">Recibida {fecha(o.tecnico_asignada_at)}{o.tecnico_terminado_at ? ` · terminada ${fecha(o.tecnico_terminado_at)}` : ""}</div>
          </div>
          {enTaller && (
            <div className="rounded-md border p-2 space-y-1 min-w-36">
              <div className="text-xs font-semibold flex items-center gap-1"><KeyRound className="w-3 h-3" />Clave</div>
              {!o.pin && !o.patron && <div className="text-sm text-muted-foreground">Sin cargar</div>}
              {o.pin && <div className="text-lg font-mono font-bold">{o.pin}</div>}
              {o.patron && <PatronVer patron={o.patron} />}
            </div>
          )}
        </div>

        {o.pc_respuesta && (
          <div className={`rounded-md px-3 py-2 text-sm font-semibold ${o.pc_respuesta === "acepto" ? "bg-success text-success-foreground" : "bg-destructive text-destructive-foreground"}`}>
            {o.pc_respuesta === "acepto" ? "✅ El cliente confirmó: seguí con la reparación" : "❌ El cliente no confirmó"} · {fecha(o.pc_respuesta_at)}
          </div>
        )}

        {editar && enTaller && !terminada ? (
          <div className="space-y-3">
            <F label="Diagnóstico"><Textarea rows={3} value={diag} onChange={e => setDiag(e.target.value)} /></F>
            <F label="Repuesto a pedir (podés pegar el link de dónde comprarlo)"><Textarea rows={2} value={rep} onChange={e => setRep(e.target.value)} placeholder="Si no lleva repuesto, dejalo vacío" /></F>
            <F label="Tu mano de obra ($)"><Input inputMode="numeric" className="w-40" value={mo} onChange={e => setMo(e.target.value.replace(/[^\d]/g, ""))} /></F>
            <div className="flex flex-wrap gap-2">
              <Button disabled={g} onClick={enviar}><Send className="w-4 h-4 mr-1" />{o.pc_enviado_at ? "Volver a enviar" : "Enviar a administración"}</Button>
              {o.pc_enviado_at && <Button variant="ghost" onClick={() => setEditar(false)}>Cancelar</Button>}
            </div>
            {o.pc_enviado_at && <p className="text-xs text-muted-foreground">Si lo volvés a enviar, administración tiene que mandar el presupuesto de nuevo.</p>}
          </div>
        ) : (
          <div className="text-sm space-y-1 rounded-md border p-3">
            {o.diagnostico && <div><b>Diagnóstico:</b> {o.diagnostico}</div>}
            {o.pc_repuesto && <div><b>Repuesto:</b> <ConLinks texto={o.pc_repuesto} /></div>}
            {o.pc_mano_obra != null && <div><b>Tu mano de obra:</b> {plata(o.pc_mano_obra)}</div>}
            {o.pc_enviado_at && <div className="text-xs text-muted-foreground">Enviado a administración {fecha(o.pc_enviado_at)}{!o.pc_respuesta && " · esperando la respuesta del cliente"}</div>}
            {enTaller && !terminada && !o.pc_respuesta && <Button size="sm" variant="outline" onClick={() => setEditar(true)}>Corregir y volver a enviar</Button>}
          </div>
        )}

        {enTaller && !terminada && o.pc_respuesta && (
          <div className="flex flex-wrap gap-2">
            <Button disabled={g} onClick={() => estado("terminado", "Terminado: el local la revisa")}>Terminado</Button>
            <Button disabled={g} variant="destructive" onClick={() => estado("sin_solucion", "Marcada sin solución")}>Sin solución</Button>
          </div>
        )}
        {enTaller && terminada && (
          <Button size="sm" variant="ghost" disabled={g} onClick={() => estado("ingresado", "Volvió a tu taller")}>Deshacer</Button>
        )}
      </CardContent>
    </Card>
  );
}

// Administradores: órdenes de PC (lo que mandó Ariel → presupuesto final al local)
function PCAdmin({ area = "pc" }: { area?: "pc" | "soft" }) {
  const [lista, setLista] = useState<any[] | null>(null);
  const [r, setR] = useState(0);
  useEffect(() => {
    db.rpc("pc_admin_lista", { p_area: area }).then(({ data, error }: any) => { if (error) toast.error(error.message); setLista(data || []); });
  }, [r]);
  if (lista === null) return <p className="text-sm text-muted-foreground">Cargando...</p>;
  const pendientes = lista.filter(o => o.tecnico_enviado_at && !o.enviado_local_at).length;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm">{pendientes ? <b>{pendientes} presupuesto(s) para mandar al local</b> : "No hay presupuestos pendientes."}</p>
        <Button size="icon" variant="outline" onClick={() => setR(x => x + 1)}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      {area === "soft" && <p className="text-xs text-muted-foreground">Órdenes SOFT que el técnico marcó "No es precio regular". Ponés el presupuesto final y lo mandás al local (los vendedores no ven la mano de obra).</p>}
      {lista.length === 0 && <p className="text-sm text-muted-foreground">{area === "soft" ? "Todavía no hay órdenes SOFT sin precio regular." : "Todavía no hay órdenes de PC."}</p>}
      {lista.map(o => <PCAdminOrden key={o.id} o={o} area={area} onCambio={() => setR(x => x + 1)} />)}
    </div>
  );
}

function PCAdminOrden({ o, area = "pc", onCambio }: { o: any; area?: "pc" | "soft"; onCambio: () => void }) {
  const tecnico = area === "soft" ? "el técnico SOFT" : "Ariel";
  const [final, setFinal] = useState<string>(o.presupuesto_final != null ? String(Math.round(o.presupuesto_final)) : "");
  const [nota, setNota] = useState<string>(o.presupuesto_nota || "");
  const [editar, setEditar] = useState(false);
  const [g, setG] = useState(false);
  const enviar = async () => {
    if (!(Number(final) > 0)) return toast.error("Poné el presupuesto final");
    setG(true);
    const { error } = await db.rpc("pc_enviar_local", { p_id: o.id, p_presupuesto: Number(final), p_nota: nota });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success(`Presupuesto enviado al local ${o.local}`);
    setEditar(false);
    onCambio();
  };
  const estadoTxt = !o.tecnico_enviado_at ? [`${tecnico === "Ariel" ? "Ariel" : "El técnico"} todavía no diagnosticó`, ""]
    : !o.enviado_local_at ? ["Para mandar presupuesto al local", "bg-warning text-warning-foreground"]
    : !o.respuesta ? ["Esperando respuesta del cliente", ""]
    : o.respuesta === "acepto" ? ["Cliente aceptó", "bg-success text-success-foreground"] : ["Cliente no aceptó", "bg-destructive text-destructive-foreground"];
  const mostrarForm = o.tecnico_enviado_at && o.estado === "en_taller" && (!o.enviado_local_at || editar);
  return (
    <Card className={o.tecnico_enviado_at && !o.enviado_local_at ? "border-2 border-warning" : ""}>
      <CardContent className="p-4 space-y-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-bold">{o.numero}</span>
          <Badge variant="outline">{o.local}</Badge>
          <Badge className={estadoTxt[1]} variant={estadoTxt[1] ? "default" : "outline"}>{estadoTxt[0]}</Badge>
          {tecTermino(o.tecnico_estado) && <Badge variant="outline">Técnico: {tecTexto(o.tecnico_estado)}</Badge>}
        </div>
        <div><b>{o.cliente_nombre}</b> · {o.cliente_telefono} · {o.equipo_tipo} {[o.equipo_marca, o.equipo_modelo].filter(Boolean).join(" ")}</div>
        <div><b>Falla:</b> {o.falla}</div>
        {o.tecnico_enviado_at && (
          <div className="rounded-md border p-2 space-y-1 bg-muted/40">
            <div className="text-xs font-semibold">Lo que mandó {tecnico} · {fecha(o.tecnico_enviado_at)}</div>
            {o.diagnostico && <div><b>Diagnóstico:</b> {o.diagnostico}</div>}
            {area === "soft"
              ? <div><b>Detalle de la reparación:</b> <ConLinks texto={o.repuesto} /></div>
              : <div><b>Repuesto:</b> {o.repuesto ? <ConLinks texto={o.repuesto} /> : "No lleva"}</div>}
            <div><b>Mano de obra:</b> {plata(o.mano_obra)}</div>
          </div>
        )}
        {o.enviado_local_at && !editar && (
          <div className="space-y-1">
            <div><b>Presupuesto final:</b> {plata(o.presupuesto_final)}{o.presupuesto_nota ? ` · ${o.presupuesto_nota}` : ""}</div>
            <div className="text-xs text-muted-foreground">Enviado al local {fecha(o.enviado_local_at)}{o.enviado_por ? ` · ${o.enviado_por}` : ""}</div>
            {o.respuesta && <div className="text-xs text-muted-foreground">Respuesta: {o.respuesta === "acepto" ? "aceptó" : "no aceptó"} · {fecha(o.respuesta_at)}{o.respuesta_por ? ` · ${o.respuesta_por}` : ""}</div>}
            {o.estado === "en_taller" && !o.respuesta && <Button size="sm" variant="ghost" onClick={() => setEditar(true)}>Cambiar presupuesto</Button>}
          </div>
        )}
        {mostrarForm && (
          <div className="flex flex-wrap items-end gap-2 pt-1">
            <div className="space-y-1">
              <Label className="text-xs">Presupuesto final para el cliente ($)</Label>
              <Input inputMode="numeric" className="w-40" value={final} onChange={e => setFinal(e.target.value.replace(/[^\d]/g, ""))} />
            </div>
            <div className="space-y-1 flex-1 min-w-48">
              <Label className="text-xs">Nota para el local (opcional)</Label>
              <Input value={nota} onChange={e => setNota(e.target.value)} placeholder="Ej: demora 5 días el repuesto" />
            </div>
            <Button disabled={g} onClick={enviar}><Send className="w-4 h-4 mr-1" />Enviar al local</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Local: presupuesto final de una orden de PC y respuesta del cliente
function PresupuestoPCLocal({ o, onCambio }: { o: any; onCambio: () => void }) {
  const [p, setP] = useState<any>(undefined);
  const [nombreR, setNombreR] = useState(leerVendedor());
  const [r, setR] = useState(0);
  useEffect(() => {
    db.rpc("pc_presupuesto", { p_id: o.id }).then(({ data }: any) => setP((data || [])[0] || null));
  }, [o.id, r]);
  if (p === undefined) return null;
  if (!p) return o.area === "soft" ? null : <div className="rounded-md border p-3 text-sm text-muted-foreground">PC: esperando el diagnóstico y presupuesto de administración.</div>;
  const responder = async (acepto: boolean) => {
    if (!nombreR.trim()) return toast.error("Escribí tu nombre");
    if (!confirm(acepto ? "¿El cliente ACEPTÓ el presupuesto?" : "¿El cliente NO aceptó el presupuesto?")) return;
    const { error } = await db.rpc("pc_responder", { p_id: o.id, p_acepto: acepto, p_nombre: nombreR.trim() });
    if (error) return toast.error(error.message);
    toast.success("Listo, se le avisó al técnico");
    setR(x => x + 1); onCambio();
  };
  return (
    <div className={`rounded-md border-2 p-3 space-y-2 text-sm ${p.respuesta ? "" : "border-warning"}`}>
      <div className="font-semibold">Presupuesto {AREA_TXT[o.area] || "PC"}: {plata(p.presupuesto_final)}</div>
      {p.presupuesto_nota && <div>{p.presupuesto_nota}</div>}
      <div className="text-xs text-muted-foreground">Enviado por administración {fecha(p.enviado_local_at)}</div>
      {p.respuesta ? (
        <Badge className={p.respuesta === "acepto" ? "bg-success text-success-foreground" : "bg-destructive text-destructive-foreground"}>
          {p.respuesta === "acepto" ? "El cliente aceptó" : "El cliente no aceptó"} · {fecha(p.respuesta_at)}{p.respuesta_por ? ` · ${p.respuesta_por}` : ""}
        </Badge>
      ) : o.estado === "en_taller" && (
        <div className="space-y-2">
          <p>Consultale al cliente y marcá la respuesta:</p>
          <Input className="max-w-xs" placeholder="Tu nombre" value={nombreR} onChange={e => setNombreR(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => responder(true)}>Aceptó</Button>
            <Button size="sm" variant="destructive" onClick={() => responder(false)}>No aceptó</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function FotosTecnico({ rutas }: { rutas: string[] }) {
  const [urls, setUrls] = useState<string[] | null>(null);
  if (!rutas?.length) return null;
  if (urls === null) {
    return <Button size="sm" variant="outline" onClick={() => { setUrls([]); urlsFotos(rutas).then(setUrls); }}><Camera className="w-4 h-4 mr-1" />Ver fotos ({rutas.length})</Button>;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {urls.length === 0 && <span className="text-xs text-muted-foreground">Cargando fotos...</span>}
      {urls.map(u => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" className="w-20 h-20 object-cover rounded-md border" /></a>)}
    </div>
  );
}

function OrdenTecnico({ o, onCambio }: { o: any; onCambio: () => void }) {
  const [diag, setDiag] = useState<string>(o.diagnostico || "");
  const [g, setG] = useState(false);
  const [terminando, setTerminando] = useState(false);
  const [fotos, setFotos] = useState<File[]>([]);
  const terminada = tecTermino(o.tecnico_estado);
  const enTaller = o.estado === "en_taller";
  const alerta = alertaTaller(o);
  // SOFT: precio regular o "No es precio regular" (cotiza el técnico)
  const esSoft = o.area === "soft";
  const gama = esSoft ? gamaSoft(o.equipo_marca, o.equipo_modelo) : null;
  const [cotizando, setCotizando] = useState(false);
  const [cotDet, setCotDet] = useState<string>(o.cot_detalle || "");
  const [cotMo, setCotMo] = useState<string>(o.cot_mano_obra != null ? String(Math.round(o.cot_mano_obra)) : "");
  const esperaCliente = esSoft && !!o.cot_enviado_at && o.cot_respuesta !== "acepto";
  const cotizar = async () => {
    if (!cotDet.trim()) return toast.error("Escribí el detalle de la reparación");
    if (!(Number(cotMo) > 0)) return toast.error("Poné el precio de tu mano de obra");
    setG(true);
    const { error } = await db.rpc("soft_cotizar", { p_id: o.id, p_detalle: cotDet, p_mano_obra: Number(cotMo) });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success("Enviado a administración: te avisamos cuando el cliente responda");
    setCotizando(false);
    onCambio();
  };
  const enviar = async (estado: string | null, ok: string, rutas: string[] | null = null) => {
    if (estado && estado !== "ingresado" && !diag.trim()) return toast.error("Escribí el diagnóstico antes de terminar");
    setG(true);
    const { error } = await db.rpc("tecnico_actualizar", { p_id: o.id, p_estado: estado, p_diagnostico: diag, p_fotos: rutas });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success(ok);
    onCambio();
  };
  const terminar = async () => {
    if (!diag.trim()) return toast.error("Escribí el diagnóstico antes de terminar");
    if (fotos.length === 0) return toast.error("Subí al menos una foto de cómo quedó el equipo");
    setG(true);
    try {
      const rutas: string[] = [];
      for (let i = 0; i < fotos.length; i++) {
        rutas.push(await subirFoto(await comprimirImagen(fotos[i]), `ordenes/${o.id}/tecnico-${Date.now()}-${i}.jpg`));
      }
      setG(false);
      await enviar("terminado", "Terminado: el local la revisa", rutas);
    } catch (e: any) {
      setG(false);
      toast.error(e?.message || String(e));
    }
  };
  const llego = async () => {
    setG(true);
    const { error } = await db.rpc("tecnico_repuesto_llego", { p_id: o.id });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success("Listo: el repuesto llegó. La orden vuelve a Ingresado");
    onCambio();
  };
  return (
    <Card className={alerta === "rojo" ? "border-2 border-destructive bg-destructive/5" : alerta === "amarillo" ? "border-2 border-warning bg-warning/10" : ""}>
      <CardContent className="p-4 space-y-3">
        {alerta && (
          <div className={`rounded-md px-3 py-2 text-sm font-semibold ${alerta === "rojo" ? "bg-destructive text-destructive-foreground" : "bg-warning text-warning-foreground"}`}>
            {alerta === "rojo" ? "Lleva 2 días o más en taller" : "Lleva 1 día en taller"} · Recordá enviar el diagnóstico
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xl font-bold">{o.numero}</span>
          {o.area && o.area !== "hard" && <Badge className="bg-primary text-primary-foreground">{AREA_TXT[o.area]}</Badge>}
          <Badge variant="outline">{o.local}</Badge>
          <Badge variant="outline">{o.tipo_ingreso === "reparacion" ? "Reparación" : "Diagnóstico"}</Badge>
          {!terminada && (o.tipo_ingreso === "diagnostico" && !o.confirmada
            ? <Badge className="bg-destructive text-destructive-foreground">Sin confirmar por el cliente</Badge>
            : <Badge className="bg-success text-success-foreground">Confirmado por el cliente</Badge>)}
          {terminada && <Badge className={o.tecnico_estado === "terminado" ? "bg-success text-success-foreground" : "bg-destructive text-destructive-foreground"}>{tecTexto(o.tecnico_estado)}</Badge>}
          {terminada && <Badge variant="outline">{enTaller ? "Esperando revisión del local" : o.estado === "terminada" ? "Revisada por el local" : "Entregada"}</Badge>}
          {o.liquidada && <Badge variant="outline">Liquidada</Badge>}
          {esSoft && !o.cot_enviado_at && <Badge variant="outline" className={gama ? "border-success text-success" : "border-warning"}>{gama ? `Precio regular · gama ${gama}` : "Sin precio regular: cotizalo"}</Badge>}
          {esSoft && o.cot_enviado_at && <Badge variant="outline" className="border-primary text-primary">No es precio regular</Badge>}
        </div>
        <div className="text-lg font-semibold">{o.equipo_tipo} {[o.equipo_marca, o.equipo_modelo].filter(Boolean).join(" ")}</div>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 text-sm">
          <div className="space-y-1">
            <div><b>Falla:</b> {o.falla}</div>
            {o.repuesto_desc && <div><b>Trabajo:</b> {o.repuesto_desc}{o.calidad ? ` · ${o.calidad}` : ""}</div>}
            {!terminada && (checklistTexto(o.ingreso_checklist) || o.ingreso) && <div><b>Cómo ingresó:</b> {[checklistTexto(o.ingreso_checklist), o.ingreso].filter(Boolean).join(". ")}</div>}
            {!terminada && o.accesorios && <div><b>Accesorios:</b> {o.accesorios}</div>}
            {o.equipo_serie && <div><b>N° serie:</b> {o.equipo_serie}</div>}
            <div className="text-xs text-muted-foreground">
              Recibida {fecha(o.tecnico_asignada_at)}{o.tecnico_terminado_at ? ` · terminada ${fecha(o.tecnico_terminado_at)}` : ""}
            </div>
          </div>
          {enTaller && (
            <div className="rounded-md border p-2 space-y-1 min-w-36">
              <div className="text-xs font-semibold flex items-center gap-1"><KeyRound className="w-3 h-3" />Clave</div>
              {!o.pin && !o.patron && <div className="text-sm text-muted-foreground">Sin cargar</div>}
              {o.pin && <div className="text-lg font-mono font-bold">{o.pin}</div>}
              {o.patron && <PatronVer patron={o.patron} />}
            </div>
          )}
        </div>
        {!terminada && o.repuesto_estado && <Recorrido o={o} />}
        {esSoft && o.cot_enviado_at && (
          <div className="rounded-md border p-3 text-sm space-y-1">
            <div><b>Detalle que mandaste:</b> {o.cot_detalle}</div>
            <div><b>Tu mano de obra:</b> {plata(o.cot_mano_obra)}</div>
            <div className="text-xs text-muted-foreground">Enviado a administración {fecha(o.cot_enviado_at)}</div>
            {o.cot_respuesta
              ? <div className={`rounded-md px-3 py-2 font-semibold ${o.cot_respuesta === "acepto" ? "bg-success text-success-foreground" : "bg-destructive text-destructive-foreground"}`}>
                  {o.cot_respuesta === "acepto" ? "✅ El cliente confirmó: seguí con la reparación" : "❌ El cliente no confirmó: marcala Sin solución"} · {fecha(o.cot_respuesta_at)}
                </div>
              : <div className="font-semibold">Esperando la respuesta del cliente</div>}
          </div>
        )}
        {esSoft && enTaller && !terminada && o.cot_respuesta !== "acepto" && (
          cotizando ? (
            <div className="rounded-md border-2 border-primary p-3 space-y-3">
              <div className="font-semibold">No es precio regular</div>
              <p className="text-xs text-muted-foreground">Lo ven solo Nati y Vane. Ellas arman el presupuesto final y se lo mandan al local.</p>
              <F label="Detalle de la reparación"><Textarea rows={3} value={cotDet} onChange={e => setCotDet(e.target.value)} placeholder="Ej: cambio de flex de carga + actualización de software" /></F>
              <F label="Tu mano de obra ($)"><Input inputMode="numeric" className="w-40" value={cotMo} onChange={e => setCotMo(e.target.value.replace(/[^\d]/g, ""))} /></F>
              <div className="flex flex-wrap gap-2">
                <Button disabled={g} onClick={cotizar}><Send className="w-4 h-4 mr-1" />{o.cot_enviado_at ? "Volver a enviar" : "Enviar a administración"}</Button>
                <Button variant="ghost" disabled={g} onClick={() => setCotizando(false)}>Cancelar</Button>
              </div>
              {o.cot_enviado_at && <p className="text-xs text-muted-foreground">Si lo volvés a enviar, administración tiene que mandar el presupuesto de nuevo.</p>}
            </div>
          ) : (
            <Button variant="outline" className="w-full border-primary text-primary" onClick={() => setCotizando(true)}>
              {o.cot_enviado_at ? "Corregir lo que mandé (no es precio regular)" : "No es precio regular"}
            </Button>
          )
        )}
        {!terminada && esperaRepuesto(o) && (
          <Button onClick={llego} disabled={g} className="w-full h-12 text-base" variant="secondary">
            <CheckCircle2 className="w-5 h-5 mr-2" />Llegó el repuesto
          </Button>
        )}
        {terminada ? (
          <>
            {o.diagnostico && <div className="text-sm"><b>Diagnóstico:</b> {o.diagnostico}</div>}
            <FotosTecnico rutas={o.fotos_tecnico || []} />
            {enTaller && !o.liquidada && (
              <Button size="sm" variant="ghost" disabled={g} onClick={() => enviar("ingresado", "Volvió a Ingresado")}>Volver a Ingresado</Button>
            )}
          </>
        ) : (
          <>
            <F label="Diagnóstico (qué tiene y qué se le hizo)">
              <Textarea rows={3} value={diag} onChange={e => setDiag(e.target.value)} />
            </F>
            {terminando ? (
              <div className="rounded-md border-2 border-success p-3 space-y-3">
                <div className="font-semibold">Fotos de cómo quedó el equipo (al menos 1)</div>
                <Fotos fotos={fotos} setFotos={setFotos} texto="Sacar o elegir fotos" />
                <div className="flex flex-wrap gap-2">
                  <Button disabled={g} onClick={terminar}>{g ? "Subiendo..." : "Confirmar terminado"}</Button>
                  <Button variant="ghost" disabled={g} onClick={() => { setTerminando(false); setFotos([]); }}>Cancelar</Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={g || diag === (o.diagnostico || "")} onClick={() => enviar(null, "Diagnóstico guardado")}>Guardar diagnóstico</Button>
                <Button disabled={g || esperaCliente} title={esperaCliente ? "Esperá que el cliente acepte el presupuesto" : undefined}
                  onClick={() => { if (!diag.trim()) return toast.error("Escribí el diagnóstico antes de terminar"); setTerminando(true); }}>Terminado</Button>
                <Button disabled={g} variant="destructive" onClick={() => enviar("sin_solucion", "Marcada sin solución")}>Sin solución</Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// El técnico carga el precio de su mano de obra y envía la liquidación
function LiquidacionTecnico({ onCambio }: { onCambio: () => void }) {
  const [pend, setPend] = useState<any[] | null>(null);
  const [enviadas, setEnviadas] = useState<any[]>([]);
  const [precios, setPrecios] = useState<Record<string, string>>(() => leerPrecios());
  const [enviando, setEnviando] = useState(false);
  const [r, setR] = useState(0);
  useEffect(() => {
    db.rpc("tecnico_liquidacion_pendiente").then(({ data, error }: any) => { if (error) toast.error(error.message); setPend(data || []); });
    db.rpc("tecnico_liquidaciones_lista").then(({ data }: any) => setEnviadas(data || []));
  }, [r]);
  const cambiar = (id: number, v: string) => {
    const nuevo = { ...precios, [id]: v.replace(/[^\d]/g, "") };
    setPrecios(nuevo); guardarPrecios(nuevo);
  };
  const lista = pend || [];
  const total = lista.reduce((s, p) => s + (Number(precios[p.orden_id]) || 0), 0);
  const puede = puedeEnviarLiquidacion(lista);
  const faltan = lista.filter(p => !(Number(precios[p.orden_id]) > 0)).length;

  const enviar = async () => {
    if (faltan) return toast.error("Poné el precio de todas las reparaciones");
    if (!confirm(`¿Enviar la liquidación por ${plata(total)}? Una vez enviada no se puede modificar.`)) return;
    // La ventana de WhatsApp se abre ya (si se abre después, el celular la bloquea)
    const ventana = window.open("", "_blank");
    setEnviando(true);
    const { data, error } = await db.rpc("tecnico_enviar_liquidacion", {
      p_items: lista.map(p => ({ orden_id: p.orden_id, precio: Number(precios[p.orden_id]) })),
    });
    setEnviando(false);
    if (error) { ventana?.close(); return toast.error(error.message); }
    const desde = fechaCorta(lista[0].terminado_at), hasta = fechaCorta(lista[lista.length - 1].terminado_at);
    const texto = `*Liquidación del técnico* (${desde === hasta ? desde : `del ${desde} al ${hasta}`})\n\n` +
      lista.map(p => `Orden ${p.numero} · ${p.equipo} · ${plata(precios[p.orden_id])}`).join("\n") +
      `\n\n*Total: ${plata(data?.total ?? total)}* (${lista.length} reparación${lista.length === 1 ? "" : "es"})`;
    const url = `https://wa.me/${WHATSAPP_LIQUIDACION}?text=${encodeURIComponent(texto)}`;
    if (ventana) ventana.location.href = url; else window.location.href = url;
    toast.success("Liquidación enviada");
    setPrecios({}); guardarPrecios({});
    setR(x => x + 1); onCambio();
  };

  if (pend === null) return <p className="text-sm text-muted-foreground">Cargando...</p>;
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-lg">Para liquidar</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {lista.length === 0 ? <p className="text-sm text-muted-foreground">No hay reparaciones terminadas para liquidar.</p> : (
            <>
              <p className="text-sm text-muted-foreground">Poné el precio de tu mano de obra en cada reparación. Se guarda en este aparato hasta que la envíes.</p>
              <div className="rounded-md border divide-y">
                {lista.map(p => (
                  <div key={p.orden_id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                    <div className="flex-1 min-w-40">
                      <div className="font-semibold">Orden {p.numero}</div>
                      <div className="text-muted-foreground">{p.equipo} · {p.local} · {fechaCorta(p.terminado_at)}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <span>$</span>
                      <Input inputMode="numeric" className="w-28 text-right" value={precios[p.orden_id] || ""} onChange={e => cambiar(p.orden_id, e.target.value)} placeholder="0" />
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-lg font-bold px-1"><span>Total</span><span>{plata(total)}</span></div>
              <Button className="w-full h-11 text-base" disabled={!puede || enviando} onClick={enviar}>
                <MessageCircle className="w-4 h-4 mr-1" />{enviando ? "Enviando..." : puede ? "Enviar a Natalia" : "Se envía el sábado"}
              </Button>
              {!puede && <p className="text-xs text-center text-muted-foreground">Podés ir cargando los precios durante la semana.</p>}
            </>
          )}
        </CardContent>
      </Card>
      {enviadas.length > 0 && <h2 className="text-lg font-semibold">Enviadas</h2>}
      {enviadas.map(l => <TarjetaLiquidacion key={l.id} l={l} />)}
    </div>
  );
}

// Una liquidación enviada (el administrador puede corregir precios y marcarla pagada)
function TarjetaLiquidacion({ l, admin, onCambio }: { l: any; admin?: boolean; onCambio?: () => void }) {
  const [ver, setVer] = useState(false);
  const [editando, setEditando] = useState<{ id: number; v: string } | null>(null);
  const guardarPrecio = async () => {
    if (!editando) return;
    const { error } = await db.rpc("liquidacion_cambiar_precio", { p_item: editando.id, p_precio: Number(editando.v) });
    if (error) return toast.error(error.message);
    toast.success("Precio corregido");
    setEditando(null); onCambio?.();
  };
  const pagada = async (si: boolean) => {
    if (si && !confirm(`¿Marcar como pagada la liquidación de ${plata(l.total)}?`)) return;
    const { error } = await db.rpc("liquidacion_marcar_pagada", { p_id: l.id, p_pagada: si });
    if (error) return toast.error(error.message);
    onCambio?.();
  };
  const desde = fechaCorta(l.desde), hasta = fechaCorta(l.hasta);
  return (
    <Card>
      <CardContent className="p-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{desde === hasta ? desde : `${desde} al ${hasta}`}</span>
          <span className="font-bold">{plata(l.total)}</span>
          {l.pagada
            ? <Badge className="bg-success text-success-foreground">Pagada {fechaCorta(l.pagada_at)}</Badge>
            : <Badge className="bg-warning text-warning-foreground">Sin pagar</Badge>}
          <span className="text-xs text-muted-foreground">Enviada {fecha(l.enviada_at)}{l.tecnico ? ` · ${l.tecnico}` : ""} · {(l.items || []).length} reparación(es)</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setVer(v => !v)}>{ver ? "Ocultar detalle" : "Ver detalle"}</Button>
          {admin && (l.pagada
            ? <Button size="sm" variant="ghost" onClick={() => pagada(false)}>Deshacer pagada</Button>
            : <Button size="sm" onClick={() => pagada(true)}>Marcar pagada</Button>)}
        </div>
        {ver && (
          <div className="rounded-md border divide-y text-sm">
            {(l.items || []).map((i: any) => (
              <div key={i.id} className="flex flex-wrap items-center gap-2 px-3 py-1.5">
                <span className="flex-1 min-w-40"><b>{i.numero}</b> · {i.equipo} · {i.local}</span>
                {editando?.id === i.id ? (
                  <span className="flex items-center gap-1">
                    <Input inputMode="numeric" className="w-24 h-8 text-right" autoFocus value={editando?.v ?? ""}
                      onChange={e => setEditando({ id: i.id, v: e.target.value.replace(/[^\d]/g, "") })} />
                    <Button size="sm" onClick={guardarPrecio}>Guardar</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditando(null)}><X className="w-4 h-4" /></Button>
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    {i.precio_original != null && <span className="text-xs text-muted-foreground line-through">{plata(i.precio_original)}</span>}
                    <b>{plata(i.precio)}</b>
                    {admin && !l.pagada && <Button size="sm" variant="ghost" onClick={() => setEditando({ id: i.id, v: String(Math.round(i.precio)) })}>Corregir</Button>}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Administradores: liquidaciones del técnico
function LiquidacionesAdmin() {
  const [lista, setLista] = useState<any[] | null>(null);
  const [r, setR] = useState(0);
  useEffect(() => {
    db.rpc("tecnico_liquidaciones_lista").then(({ data, error }: any) => { if (error) toast.error(error.message); setLista(data || []); });
  }, [r]);
  if (lista === null) return <p className="text-sm text-muted-foreground">Cargando...</p>;
  const sinPagar = lista.filter(l => !l.pagada).reduce((s, l) => s + Number(l.total), 0);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-sm">Sin pagar: <b>{plata(sinPagar)}</b></div>
        <Button size="icon" variant="outline" onClick={() => setR(x => x + 1)}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      {lista.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay liquidaciones enviadas.</p>}
      {lista.map(l => <TarjetaLiquidacion key={l.id} l={l} admin onCambio={() => setR(x => x + 1)} />)}
    </div>
  );
}

// Solo administradores: borrar (con advertencia)
function BotonBorrar({ texto, rpc, id, onBorrado }: { texto: string; rpc: string; id: number; onBorrado: () => void }) {
  const [g, setG] = useState(false);
  const borrar = async () => {
    if (!confirm(`¿Estás seguro/a de que querés borrar ${texto}?\n\nSe borra con todo su historial y no se puede deshacer.`)) return;
    setG(true);
    const { error } = await db.rpc(rpc, { p_id: id });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success("Borrado");
    onBorrado();
  };
  return (
    <div className="border-t pt-3 flex justify-end">
      <Button variant="destructive" size="sm" disabled={g} onClick={borrar}><Trash2 className="w-4 h-4 mr-1" />{g ? "Borrando..." : `Borrar ${texto}`}</Button>
    </div>
  );
}

function Dato({ l, v }: { l: string; v: string }) {
  return <div><span className="text-muted-foreground">{l}:</span> {v}</div>;
}
