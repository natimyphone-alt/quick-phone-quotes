import { createFileRoute } from "@tanstack/react-router";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { useEsNuevo } from "@/lib/novedades";
import { comprimirImagen, subirFoto, urlsFotos } from "@/lib/fotos";
import { Camera, CheckCircle2, Clock, MessageCircle, RefreshCw, Search, Send, Trash2, X } from "lucide-react";
import { abrirWhatsApp } from "@/lib/whatsapp";

export const Route = createFileRoute("/app/reclamos")({
  component: ReclamosPage,
});

// Las tablas de reclamos todavía no están en los tipos generados de Supabase.
const db = supabase as any;

// ------------------------------------------------------------------
// Textos y opciones
// ------------------------------------------------------------------
const FRASE_FIJA = "Vamos a revisar tu caso y te contactamos a la brevedad.";

const TEMAS = [
  { v: "producto", l: "Producto" },
  { v: "reparacion", l: "Reparación (reingreso)" },
  { v: "varios", l: "Varios" },
  { v: "uso_nc", l: "Uso de nota de crédito", deshabilitado: false },
];
// Temas de casos cargados antes de la etapa 1
const TEMAS_VIEJOS = [
  { v: "cambio", l: "Producto" },
  { v: "reclamo", l: "Varios" },
];
// Estados de producto usados antes de la etapa 1 (solo para mostrar casos viejos)
const ESTADOS_PRODUCTO = [
  { v: "sellado", l: "Sellado, sin abrir" },
  { v: "intacto_completo", l: "Abierto pero impecable y completo" },
  { v: "abierto_completo", l: "Abierto, usado, completo" },
  { v: "usado", l: "Usado / con marcas de uso" },
  { v: "danado", l: "Dañado (golpe, roto, mojado)" },
  { v: "incompleto", l: "Le falta algo (caja, cable, accesorio)" },
];
// Cómo vuelve un equipo reparado (reingresos)
const ESTADOS_EQUIPO = [
  { v: "eq_igual", l: "Igual que cuando se entregó (sin marcas nuevas)" },
  { v: "eq_golpeado", l: "Con golpes, rayas o vidrio roto nuevos" },
  { v: "eq_mojado", l: "Mojado o con señales de humedad" },
  { v: "eq_manipulado", l: "Abierto o tocado por otro técnico" },
  { v: "eq_falta_pieza", l: "Le falta algo (tornillos, tapa, bandeja SIM)" },
];
const ESTADOS_TODOS = [...ESTADOS_PRODUCTO, ...ESTADOS_EQUIPO];
const QUE_PIDE = [
  { v: "cambio", l: "Cambio de producto" },
  { v: "devolucion", l: "Devolución (nota de crédito)" },
];
// Opciones de casos viejos (solo para mostrarlos)
const QUE_PIDE_TODOS = [
  ...QUE_PIDE,
  { v: "nota_credito", l: "Nota de crédito" },
  { v: "revision", l: "Que revisemos el equipo / una respuesta" },
];
const pideDevolucion = (c: any) => c.que_pide === "devolucion" || c.que_pide === "nota_credito";
const FORMAS_PAGO = ["Efectivo", "Débito", "Crédito", "QR / Mercado Pago", "Transferencia", "Nota de crédito"];
const CALIDADES = ["Original", "OLED", "No lleva repuesto"];

const ESTADOS: Record<string, string> = {
  nuevo: "Nuevo",
  en_revision: "En revisión",
  esperando_taller: "Esperando taller",
  esperando_cliente: "Esperando cliente",
  con_vanesa: "Espera resolución",
  resuelto: "Resuelto",
};

const COLOR_UI: Record<string, { label: string; badge: string; box: string }> = {
  verde: { label: "VERDE", badge: "bg-success text-success-foreground", box: "border-success bg-success/10" },
  amarillo: { label: "AMARILLO", badge: "bg-warning text-warning-foreground", box: "border-warning bg-warning/10" },
  rojo: { label: "ROJO", badge: "bg-destructive text-destructive-foreground", box: "border-destructive bg-destructive/10" },
};

const labelDe = (lista: { v: string; l: string }[], v: string) => lista.find(x => x.v === v)?.l ?? v;
const temaDe = (v: string) => labelDe([...TEMAS, ...TEMAS_VIEJOS], v);
const esProducto = (c: any) => c.tipo === "producto" || c.tipo === "cambio";
const siNo = (v: any) => (v === true ? "Sí" : v === false ? "No" : "—");
const hoyISO = () => new Date().toLocaleDateString("en-CA");
const fecha = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short", hour12: false }) : "—");
const fechaCorta = (d?: string | null) => (d ? new Date(d + "T12:00:00").toLocaleDateString("es-AR") : "—");

// Teléfonos de Neuquén/Río Negro: 2994721359 → 5492994721359 para WhatsApp
function telWhatsApp(tel?: string | null) {
  let t = (tel || "").replace(/\D/g, "");
  if (t.startsWith("0")) t = t.slice(1);
  if (t.length === 10) t = "549" + t;
  return t;
}


// ------------------------------------------------------------------
// Locales (se leen con una función de la base)
// ------------------------------------------------------------------
type Local = { id: string; nombre: string };
let localesCache: Promise<Local[]> | null = null;
function cargarLocales(): Promise<Local[]> {
  if (!localesCache) {
    localesCache = (db.rpc("reclamos_sucursales") as Promise<any>).then(({ data, error }: any) => {
      if (error) {
        localesCache = null;
        toast.error("No se pudieron leer los locales: falta correr la actualización de locales en Supabase");
        return [];
      }
      return (data || []).map((x: any) => ({ id: String(x.id), nombre: x.nombre }));
    });
  }
  return localesCache as Promise<Local[]>;
}
// Agrega el nombre del local a cada caso
async function conNombreLocal<T extends { sucursal_id?: any }>(casos: T[]): Promise<(T & { sucursal_nombre?: string })[]> {
  const locales = await cargarLocales();
  return casos.map(c => ({ ...c, sucursal_nombre: locales.find(l => l.id === String(c.sucursal_id))?.nombre }));
}

// ------------------------------------------------------------------
// Sesión: sale del usuario del Hub (un usuario por local)
// ------------------------------------------------------------------
type Sesion = { modo: "local" | "encargado"; sucursal_id?: string; nombre: string };
const CLAVE_VENDEDOR = "pendientes_vendedor";
const leerVendedor = () => { try { return localStorage.getItem(CLAVE_VENDEDOR) || ""; } catch { return ""; } };
const guardarVendedor = (v: string) => { try { localStorage.setItem(CLAVE_VENDEDOR, v); } catch { /* sin almacenamiento */ } };

const SesionCtx = createContext<Sesion>({ modo: "local", nombre: "" });
const useSesion = () => useContext(SesionCtx);

// ------------------------------------------------------------------
// Página
// ------------------------------------------------------------------
function ReclamosPage() {
  const { user, isAdmin, nombre, sucursalId } = useAuth();
  const [rol, setRol] = useState<string | null>(null);
  const [tab, setTab] = useState("nuevo");
  const [recarga, setRecarga] = useState(0);
  const [vendedor, setVendedor] = useState("");

  // Se vuelve a consultar el rol cuando cambia el usuario (por ejemplo, al terminar de iniciar sesión)
  useEffect(() => {
    if (!user) return;
    db.rpc("reclamos_rol").then(({ data }: any) => setRol(data || ""));
  }, [user?.id]);
  useEffect(() => { setVendedor(leerVendedor()); }, []);

  if (rol === null) return <p className="text-muted-foreground">Cargando...</p>;

  const loginAdmin = isAdmin || rol === "administrador";
  const puedeGestionar = loginAdmin || rol === "encargado";

  if (rol === "tecnico") {
    return <p className="text-muted-foreground py-8 text-center">Pendientes no está disponible para el usuario técnico.</p>;
  }
  if (!puedeGestionar && !sucursalId) {
    return (
      <p className="text-destructive py-8 text-center">
        Este usuario no tiene un local asignado. Pedile a Vanesa que lo asigne en la tabla de usuarios.
      </p>
    );
  }

  const sesion: Sesion = puedeGestionar
    ? { modo: "encargado", nombre: nombre || (loginAdmin ? "Administración" : "Encargado") }
    : { modo: "local", sucursal_id: String(sucursalId), nombre: vendedor || nombre || "Vendedor" };

  return (
    <SesionCtx.Provider value={sesion}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold">Pendientes</h1>
            <p className="text-sm text-muted-foreground">{puedeGestionar ? "Todos los locales" : nombre}</p>
          </div>
          {!puedeGestionar && (
            <div className="w-48 space-y-1">
              <Label className="text-xs">Vendedor de turno</Label>
              <Input value={vendedor} placeholder="Tu nombre"
                onChange={e => { setVendedor(e.target.value); guardarVendedor(e.target.value); }} />
            </div>
          )}
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className={`grid w-full h-auto gap-1 grid-cols-2 ${loginAdmin ? "sm:grid-cols-6" : puedeGestionar ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}>
            <TabsTrigger value="nuevo">Nuevo caso</TabsTrigger>
            <TabsTrigger value="casos">Casos</TabsTrigger>
            <TabsTrigger value="resueltos">Resueltos</TabsTrigger>
            <TabsTrigger value="nc">Notas de crédito</TabsTrigger>
            {loginAdmin && <TabsTrigger value="mails">Mails de clientes</TabsTrigger>}
            {puedeGestionar && <TabsTrigger value="resumen">Resumen</TabsTrigger>}
          </TabsList>

          <TabsContent value="nuevo">
            <NuevoCaso puedeElegirLocal={puedeGestionar} onCreado={() => setRecarga(r => r + 1)} irACasos={() => setTab("casos")} />
          </TabsContent>
          <TabsContent value="casos">
            <ListaCasos puedeGestionar={puedeGestionar} esAdmin={loginAdmin} recarga={recarga} />
          </TabsContent>
          <TabsContent value="resueltos">
            <ListaCasos puedeGestionar={puedeGestionar} esAdmin={loginAdmin} recarga={recarga} resueltos />
          </TabsContent>
          <TabsContent value="nc">
            <NotasCredito puedeGestionar={puedeGestionar} recarga={recarga} />
          </TabsContent>
          {loginAdmin && (
            <TabsContent value="mails">
              <MailsClientes />
            </TabsContent>
          )}
          {puedeGestionar && (
            <TabsContent value="resumen">
              <Resumen esAdmin={loginAdmin} />
            </TabsContent>
          )}
        </Tabs>
      </div>
    </SesionCtx.Provider>
  );
}

// ------------------------------------------------------------------
// Aviso al grupo de pendientes
// ------------------------------------------------------------------
const TIPO_CORTO: Record<string, string> = {
  producto: "PRODUCTO", reparacion: "REINGRESO", varios: "VARIOS", uso_nc: "USO DE NOTA DE CRÉDITO",
  cambio: "PRODUCTO", reclamo: "VARIOS",
};

function textoGrupo(c: any, local?: string, conFotos = false) {
  const color = COLOR_UI[c.color]?.label ?? "";
  const l: string[] = [];
  l.push(`*CASO ${c.numero} – ${color} – ${TIPO_CORTO[c.tipo] ?? c.tipo}*`);
  l.push(`Local: ${local || c.sucursal_nombre || "-"} · Vendedor: ${c.atendido_por}`);
  l.push(`Cliente: ${c.cliente_nombre} · ${c.cliente_telefono}`);
  if (c.tipo === "reparacion") {
    l.push(`Orden y equipo: ${c.producto_u_orden}`);
    l.push(`Ingresó: ${fechaCorta(c.rep_fecha_ingreso)} · Entregado: ${fechaCorta(c.fecha_compra)}`);
    l.push(`Taller: ${c.rep_taller || "-"}`);
    l.push(`Qué se le hizo: ${c.rep_trabajo || "-"}`);
    l.push(`Repuesto: ${c.rep_calidad || "-"}`);
    l.push(`Remito de ingreso: ${c.rep_remito || "-"}`);
    l.push(`Presupuesto: ${c.rep_presupuesto || "-"}`);
    l.push(`Seña: ${c.rep_sena || "-"}`);
    l.push(`Saldo: ${c.rep_saldo || "-"}`);
    l.push(`Estado del equipo al ingreso: ${estadoIngresoTexto(c) || labelDe(ESTADOS_TODOS, c.estado_producto)}`);
  } else if (esProducto(c)) {
    l.push(`Producto: ${c.producto_u_orden}${c.es_original_marca ? " (ORIGINAL)" : ""}`);
    l.push(`Compró: ${fechaCorta(c.fecha_compra)} · Pagó con: ${c.forma_pago} · Ticket: ${c.con_ticket ? "Sí" : "No"}`);
    if (c.prod_fallado != null) {
      l.push(`Fallado: ${siNo(c.prod_fallado)}${c.prod_fallado && c.prod_falla ? ` (${c.prod_falla})` : ""}`);
      l.push(`Completo con accesorios: ${siNo(c.prod_completo)} · Packaging en buen estado: ${siNo(c.prod_packaging_ok)}`);
      l.push(`Marcas de uso: ${siNo(c.prod_marcas_uso)}${c.prod_marcas_uso && c.prod_marcas_desc ? ` (${c.prod_marcas_desc})` : ""}`);
      if (c.prod_liquidacion != null) l.push(`Liquidación o promo: ${siNo(c.prod_liquidacion)}`);
      if (c.prod_probado_venta != null) l.push(`Se probó antes de vender: ${siNo(c.prod_probado_venta)}`);
    } else if (c.estado_producto) {
      l.push(`Estado: ${labelDe(ESTADOS_TODOS, c.estado_producto)}`);
    }
  } else if (c.tipo === "uso_nc") {
    l.push(`Nota de crédito: ${c.producto_u_orden || "-"}`);
  } else if (c.tema_detalle) {
    l.push(`Tema: ${c.tema_detalle}`);
  }
  if (c.que_pasa) l.push(`${c.tipo === "reparacion" ? "Qué falla ahora" : c.tipo === "uso_nc" ? "Qué se lleva" : "Motivo del reclamo"}: ${c.que_pasa}`);
  if (c.que_probamos) l.push(`Qué probamos: ${c.que_probamos}`);
  if (c.que_pide) l.push(`Pide: ${labelDe(QUE_PIDE_TODOS, c.que_pide)}`);
  if (c.amenaza_externa) l.push("ATENCIÓN: nombró Defensa del Consumidor, abogado o redes");
  l.push("");
  l.push(c.color === "verde" ? `VERDE – resuelto por el vendedor (${c.motivo_color})` : `Motivo: ${c.motivo_color}`);
  if (!conFotos) l.push("Fotos: en el Hub, caso " + c.numero);
  return l.join("\n");
}

// Resumen completo del caso: ficha + todo lo que pasó + cómo quedó
function textoResumen(c: any, eventos: any[]) {
  const color = COLOR_UI[c.color]?.label ?? "";
  const ficha = textoGrupo(c).split("\n");
  // la ficha sin su título ni sus líneas finales (motivo y fotos)
  const fin = ficha.findIndex(x => x === "");
  const cuerpo = ficha.slice(1, fin === -1 ? undefined : fin);
  const l: string[] = [];
  l.push(`*RESUMEN CASO ${c.numero} – ${color} – ${TIPO_CORTO[c.tipo] ?? c.tipo}*`);
  l.push(`Estado: ${ESTADOS[c.estado] ?? c.estado}${c.responsable ? ` · Lo tiene: ${c.responsable}` : ""}`);
  l.push("");
  l.push(...cuerpo);
  l.push("");
  l.push("*Qué pasó:*");
  eventos.forEach(e => {
    const cuando = new Date(e.created_at).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
    // "Estado: nuevo → con_vanesa" → "Estado: Nuevo → Espera resolución"
    const texto = e.tipo === "comentario"
      ? `"${e.texto}"`
      : String(e.texto).replace(/\b(nuevo|en_revision|esperando_taller|esperando_cliente|con_vanesa|resuelto|verde|amarillo|rojo)\b/g,
          (m: string) => ESTADOS[m] ?? COLOR_UI[m]?.label ?? m);
    l.push(`- ${cuando} · ${e.autor}: ${texto}`);
  });
  l.push("");
  if (c.resolucion) l.push(`*Decisión:* ${c.resolucion}`);
  if (c.nota_credito_autorizada_por)
    l.push(`*Corresponde nota de crédito* (decidió ${c.nota_credito_autorizada_por})${c.nota_credito_nro ? ` · ${c.nota_credito_nro}` : ""}`);
  if (c.estado === "resuelto") l.push(`*Caso cerrado*${c.resuelto_at ? ` el ${fecha(c.resuelto_at)}` : ""}`);
  else if (c.vence_at) l.push(`Plazo para resolver: ${fecha(c.vence_at)}`);
  return l.join("\n").replace(/\n{3,}/g, "\n\n");
}

// Solo en el celular se ofrece "Compartir" (en la compu abre la app de escritorio y se traba)
const esCelular = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

async function compartirCelular(texto: string, files: File[] = []): Promise<boolean> {
  const nav: any = navigator;
  try {
    if (files.length && nav.canShare?.({ files, text: texto })) await nav.share({ files, text: texto });
    else await nav.share({ text: texto });
    return true;
  } catch {
    return false;
  }
}

async function copiarTexto(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    // Navegadores viejos
    const t = document.createElement("textarea");
    t.value = texto; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove();
  }
}

// Ventana con el resumen listo para copiar y pegar en el grupo de pendientes
function ResumenGrupo({ titulo, texto, files, onListo, onClose }: {
  titulo: string; texto: string; files?: () => Promise<File[]>; onListo?: () => void; onClose: () => void;
}) {
  const [listo, setListo] = useState(false);
  const copiar = async () => {
    await copiarTexto(texto);
    toast.success("Resumen copiado: pegalo en el grupo de pendientes");
    setListo(true);
    onListo?.();
  };
  const compartir = async () => {
    const fs = files ? await files().catch(() => []) : [];
    if (await compartirCelular(texto, fs)) { setListo(true); onListo?.(); }
  };
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{titulo}</DialogTitle></DialogHeader>
        <pre className="whitespace-pre-wrap text-sm bg-muted rounded-md p-3 font-sans max-h-[50vh] overflow-y-auto">{texto}</pre>
        <p className="text-sm text-muted-foreground">
          Tocá <b>Copiar resumen</b>, abrí el grupo de pendientes en WhatsApp y pegalo. Las fotos adjuntalas vos.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={copiar}><Send className="w-4 h-4 mr-1" />Copiar resumen</Button>
          {esCelular() && <Button variant="outline" onClick={compartir}>Compartir (con fotos)</Button>}
          <Button variant="ghost" onClick={onClose}>{listo ? "Listo" : "Cerrar"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

async function marcarAvisado(id: number, autor: string, momento: "alta" | "resolucion" = "alta") {
  const { error } = await db.rpc("reclamos_marcar_avisado", { p_id: id, p_autor: autor, p_momento: momento });
  if (error) toast.error(`No se pudo registrar el aviso: ${error.message}`);
  return !error;
}

function BotonesGrupo({ caso, local, files, onAvisado, momento = "alta", texto }: {
  caso: any; local?: string; files: () => Promise<File[]>; onAvisado: () => void;
  momento?: "alta" | "resolucion"; texto?: () => string;
}) {
  const sesion = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [avisado, setAvisado] = useState(false);
  const cerrar = () => { setAbierto(false); if (avisado) onAvisado(); };
  return (
    <>
      <Button onClick={() => setAbierto(true)}>
        <Send className="w-4 h-4 mr-1" />{momento === "resolucion" ? "Resumen de la resolución para el grupo" : "Resumen para el grupo de pendientes"}
      </Button>
      {abierto && (
        <ResumenGrupo
          titulo={momento === "resolucion" ? `Resolución del caso ${caso.numero}` : `Caso ${caso.numero}`}
          texto={texto ? texto() : textoGrupo(caso, local)}
          files={momento === "alta" ? files : undefined}
          onListo={async () => { if (!avisado && (await marcarAvisado(caso.id, sesion.nombre, momento))) setAvisado(true); }}
          onClose={cerrar}
        />
      )}
    </>
  );
}

// ------------------------------------------------------------------
// 1. Nuevo caso (la ficha)
// ------------------------------------------------------------------
type SN = boolean | null; // pregunta de sí o no: null = sin responder

const FORM_VACIO = {
  sucursal_id: "",
  atendido_por: "",
  cliente_nombre: "",
  cliente_telefono: "",
  tipo: "producto",
  tema_detalle: "",
  producto_u_orden: "",
  fecha_compra: hoyISO(),
  forma_pago: "",
  con_ticket: true,
  es_original_marca: false,
  prod_fallado: null as SN,
  prod_falla: "",
  prod_completo: null as SN,
  prod_packaging_ok: null as SN,
  prod_marcas_uso: null as SN,
  prod_marcas_desc: "",
  prod_liquidacion: null as SN,
  prod_probado_venta: null as SN,
  estado_producto: "",
  que_pasa: "",
  que_probamos: "",
  que_pide: "",
  amenaza_externa: false,
  // Solo reingresos de reparación
  rep_fecha_ingreso: "",
  rep_taller: "",
  rep_trabajo: "",
  rep_calidad: "",
  rep_remito: "",
  rep_presupuesto: "",
  rep_sena: "",
  rep_saldo: "",
  rep_estado_hoy: "",
  rep_estado_checklist: {} as Record<string, boolean>,
  nc_id: null as number | null,
};

const CHECK_ESTADO: [string, string][] = [
  ["no_enciende", "No enciende"], ["pantalla_rota", "Pantalla rota o marcada"], ["tapa_rota", "Tapa trasera rota"],
  ["golpes", "Golpes"], ["rayas", "Rayas"], ["humedad", "Signos de humedad"], ["bateria_hinchada", "Batería hinchada"],
  ["sin_bandeja", "Sin bandeja SIM"], ["sin_chip", "Sin chip"], ["sin_sd", "Sin tarjeta SD"],
  ["faltan_botones", "Le faltan teclas o botones"], ["otro_taller", "Viene de otro taller"],
];
const estadoIngresoTexto = (c: any) => {
  const marcas = CHECK_ESTADO.filter(([k]) => c?.rep_estado_checklist?.[k]).map(([, l]) => l).join(", ");
  return [marcas, c.rep_estado_hoy].filter(Boolean).join(". ") || (c.rep_estado_checklist ? "Sin observaciones" : "");
};

const CAMPOS_REP = ["rep_fecha_ingreso", "rep_taller", "rep_trabajo", "rep_calidad", "rep_remito", "rep_presupuesto", "rep_sena", "rep_saldo", "rep_estado_hoy", "rep_estado_checklist"] as const;
const CAMPOS_PROD = ["prod_fallado", "prod_falla", "prod_completo", "prod_packaging_ok", "prod_marcas_uso", "prod_marcas_desc", "prod_liquidacion", "prod_probado_venta"] as const;

// Cartel del horario de respuesta
function CartelHorario() {
  return (
    <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm flex gap-2">
      <Clock className="w-4 h-4 mt-0.5 shrink-0" />
      <div>
        <b>Horario de respuesta: días hábiles de 9 a 17 hs.</b> Los casos amarillos y rojos que entren en ese horario se
        responden en el día. Los que entren fuera de ese horario se responden el siguiente día hábil.
      </div>
    </div>
  );
}

function NuevoCaso({ puedeElegirLocal, onCreado, irACasos }: { puedeElegirLocal: boolean; onCreado: () => void; irACasos: () => void }) {
  const { user } = useAuth();
  const sesion = useSesion();
  const sucursalId = sesion.modo === "local" ? sesion.sucursal_id : undefined;
  const nombre = sesion.modo === "local" ? leerVendedor() : sesion.nombre;
  const [form, setForm] = useState({ ...FORM_VACIO });
  const [fotos, setFotos] = useState<File[]>([]);
  const [sucursales, setSucursales] = useState<Local[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [creado, setCreado] = useState<any>(null);
  const [fotosCreado, setFotosCreado] = useState<File[]>([]);

  useEffect(() => {
    cargarLocales().then(setSucursales);
  }, []);
  // Reingreso desde una orden entregada: /app/reclamos?orden=ID
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("orden");
    if (!id) return;
    window.history.replaceState(null, "", window.location.pathname);
    db.from("ordenes").select("*").eq("id", Number(id)).single().then(({ data, error }: any) => {
      if (error || !data) return toast.error("No se encontró la orden para el reingreso");
      setForm(f => ({ ...f, tipo: "reparacion", estado_producto: "", ...datosDeOrden(data, f),
        sucursal_id: f.sucursal_id || String(data.sucursal_id) }));
      toast.success(`Reingreso de la orden ${data.numero}: revisá los datos y completá lo que falta`);
    });
  }, []);
  useEffect(() => {
    setForm(f => ({ ...f, sucursal_id: f.sucursal_id || sucursalId || "", atendido_por: f.atendido_por || nombre || "" }));
  }, [sucursalId, nombre]);

  const set = (k: keyof typeof FORM_VACIO, v: any) => setForm(f => ({ ...f, [k]: v }));
  const tema = form.tipo;
  const esReparacion = tema === "reparacion";
  const esProd = tema === "producto";
  const esVarios = tema === "varios";
  const esUsoNc = tema === "uso_nc";
  const [ncElegida, setNcElegida] = useState<any>(null);

  const faltantes = () => {
    const f: string[] = [];
    const vacio = (v: string) => !v || !v.trim();
    if (!form.sucursal_id) f.push("local");
    if (vacio(form.atendido_por)) f.push("vendedor");
    if (vacio(form.cliente_nombre)) f.push("nombre del cliente");
    if (form.cliente_telefono.replace(/\D/g, "").length < 8) f.push("teléfono del cliente");
    if (esReparacion) {
      if (vacio(form.producto_u_orden)) f.push("N° de orden y equipo");
      if (!form.rep_fecha_ingreso) f.push("fecha de ingreso");
      if (!form.fecha_compra) f.push("fecha de entrega");
      if (form.rep_fecha_ingreso && form.fecha_compra && form.rep_fecha_ingreso > form.fecha_compra)
        f.push("la fecha de ingreso no puede ser posterior a la de entrega");
      if (vacio(form.rep_taller)) f.push("taller");
      if (vacio(form.rep_trabajo)) f.push("qué se le hizo");
      if (!form.rep_calidad) f.push("calidad del repuesto");
      if (vacio(form.rep_remito)) f.push("qué dice el remito de ingreso");
      if (vacio(form.rep_presupuesto)) f.push("presupuesto que se pasó");
      if (vacio(form.rep_sena)) f.push("seña (cuándo y cómo pagó)");
      if (vacio(form.rep_saldo)) f.push("saldo (cuándo y cómo pagó)");
    }
    if (esProd) {
      if (vacio(form.producto_u_orden)) f.push("producto");
      if (!form.fecha_compra) f.push("fecha de compra");
      if (!form.forma_pago) f.push("forma de pago");
      if (form.prod_fallado === null) f.push("¿está fallado?");
      if (form.prod_fallado && vacio(form.prod_falla)) f.push("descripción de la falla");
      if (form.prod_completo === null) f.push("¿está completo?");
      if (form.prod_packaging_ok === null) f.push("¿packaging en buen estado?");
      if (form.prod_marcas_uso === null) f.push("¿tiene marcas de uso?");
      if (form.prod_marcas_uso && vacio(form.prod_marcas_desc)) f.push("descripción de las marcas de uso");
      if (form.prod_liquidacion === null) f.push("¿se vendió en liquidación o promo?");
      if (form.prod_probado_venta === null) f.push("¿se probó antes de vender?");
    }
    if (esVarios && vacio(form.tema_detalle)) f.push("de qué se trata");
    if (esUsoNc && !form.nc_id) f.push("elegir la nota de crédito");
    if (vacio(form.que_pasa)) f.push(esUsoNc ? "qué se lleva" : esReparacion ? "qué falla ahora" : "motivo del reclamo");
    if (!esVarios && !esUsoNc) {
      if (vacio(form.que_probamos)) f.push("qué probamos");
      if (esProd && !form.que_pide) f.push("qué pide el cliente");
      if (fotos.length === 0) f.push("al menos una foto");
    }
    return f;
  };

  const enviar = async () => {
    if (!user) return;
    const falta = faltantes();
    if (falta.length) return toast.error(`Falta completar: ${falta.join(", ")}`);
    setEnviando(true);
    try {
      const rutas: string[] = [];
      const comprimidas: File[] = [];
      for (let i = 0; i < fotos.length; i++) {
        const blob = await comprimirImagen(fotos[i]);
        comprimidas.push(new File([blob], `foto-${i + 1}.jpg`, { type: "image/jpeg" }));
        rutas.push(await subirFoto(blob, `pendientes/${form.sucursal_id}/${Date.now()}-${i}.jpg`));
      }

      const datos: Record<string, any> = { ...form, user_id: user.id, fotos: rutas };
      const vaciar = (campos: readonly string[]) => campos.forEach(k => (datos[k] = null));
      if (!datos.prod_fallado) datos.prod_falla = null;
      if (!esUsoNc) datos.nc_id = null;
      if (!datos.prod_marcas_uso) datos.prod_marcas_desc = null;
      if (esReparacion) {
        datos.forma_pago = "Reparación (ver seña y saldo)";
        datos.con_ticket = true;
        datos.es_original_marca = false;
        datos.tema_detalle = null;
        datos.estado_producto = null;
        datos.que_pide = null;
        vaciar(CAMPOS_PROD);
      } else if (esProd) {
        datos.estado_producto = null;
        datos.tema_detalle = null;
        vaciar(CAMPOS_REP);
      } else if (esUsoNc) {
        datos.producto_u_orden = null;
        datos.fecha_compra = null;
        datos.forma_pago = null;
        datos.con_ticket = false;
        datos.es_original_marca = false;
        datos.estado_producto = null;
        datos.tema_detalle = null;
        datos.que_probamos = null;
        datos.que_pide = null;
        vaciar(CAMPOS_REP);
        vaciar(CAMPOS_PROD);
      } else {
        // Varios
        datos.producto_u_orden = datos.producto_u_orden?.trim() || null;
        datos.fecha_compra = null;
        datos.forma_pago = null;
        datos.con_ticket = false;
        datos.es_original_marca = false;
        datos.estado_producto = null;
        datos.que_probamos = datos.que_probamos?.trim() || null;
        datos.que_pide = datos.que_pide || null;
        vaciar(CAMPOS_REP);
        vaciar(CAMPOS_PROD);
      }

      const { data, error } = await db.from("reclamos").insert(datos).select("*").single();
      if (error) throw new Error(error.message);
      if (sesion.modo === "local") guardarVendedor(form.atendido_por.trim());
      setFotosCreado(comprimidas);
      setCreado(data);
      onCreado();
    } catch (e: any) {
      toast.error(e.message || "No se pudo guardar el caso");
    } finally {
      setEnviando(false);
    }
  };

  const otroCaso = () => {
    setCreado(null);
    setFotos([]);
    setFotosCreado([]);
    setNcElegida(null);
    setForm({ ...FORM_VACIO, sucursal_id: form.sucursal_id, atendido_por: form.atendido_por });
  };

  if (creado) {
    const local = sucursales.find(s => s.id === String(creado.sucursal_id))?.nombre;
    return <Resultado caso={creado} local={local} fotos={fotosCreado} otroCaso={otroCaso} irACasos={irACasos} />;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="space-y-3"><CartelHorario /><CardTitle>Ficha del caso</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {puedeElegirLocal && (
            <F label="Local *">
              <Select value={form.sucursal_id} onValueChange={v => set("sucursal_id", v)}>
                <SelectTrigger><SelectValue placeholder="Elegí el local" /></SelectTrigger>
                <SelectContent>{sucursales.map(s => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}</SelectContent>
              </Select>
            </F>
          )}
          <F label="Vendedor *"><Input value={form.atendido_por} onChange={e => set("atendido_por", e.target.value)} /></F>

          <F label="Tema *" full>
            <Select value={form.tipo} onValueChange={v => { setNcElegida(null); setForm(f => ({ ...f, tipo: v, estado_producto: "", rep_calidad: "", nc_id: null })); }}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TEMAS.map(o => <SelectItem key={o.v} value={o.v} disabled={o.deshabilitado}>{o.l}</SelectItem>)}
              </SelectContent>
            </Select>
          </F>

          {esUsoNc && (
            <BuscarNC sucursalId={form.sucursal_id} elegida={ncElegida}
              onElegir={nc => {
                setNcElegida(nc);
                setForm(f => ({ ...f, nc_id: nc?.id ?? null,
                  cliente_nombre: nc ? (f.cliente_nombre || nc.cliente_nombre) : f.cliente_nombre,
                  cliente_telefono: nc ? (f.cliente_telefono || nc.cliente_telefono) : f.cliente_telefono }));
              }} />
          )}

          <F label="Nombre del cliente *"><Input value={form.cliente_nombre} onChange={e => set("cliente_nombre", e.target.value)} /></F>
          <F label="Teléfono del cliente *">
            <Input inputMode="tel" placeholder="299 4 123456" value={form.cliente_telefono} onChange={e => set("cliente_telefono", e.target.value)} />
          </F>

          {esReparacion && (
            <>
              <Seccion titulo="Datos de la reparación original" />
              <BuscarOrden onElegir={o => setForm(f => ({ ...f, ...datosDeOrden(o, f) }))} />
              <F label="N° de orden y equipo *" full>
                <Input placeholder="Ej: 343R Moto G51" value={form.producto_u_orden} onChange={e => set("producto_u_orden", e.target.value)} />
              </F>
              <F label="Cuándo ingresó el equipo *">
                <Input type="date" max={hoyISO()} value={form.rep_fecha_ingreso} onChange={e => set("rep_fecha_ingreso", e.target.value)} />
              </F>
              <F label="Cuándo se le entregó al cliente *">
                <Input type="date" max={hoyISO()} value={form.fecha_compra} onChange={e => set("fecha_compra", e.target.value)} />
              </F>
              <F label="En qué taller se reparó *">
                <Input placeholder="Ej: Lucas, Illia, Tana" value={form.rep_taller} onChange={e => set("rep_taller", e.target.value)} />
              </F>
              <F label="Calidad del repuesto que se puso *">
                <Select value={form.rep_calidad} onValueChange={v => set("rep_calidad", v)}>
                  <SelectTrigger><SelectValue placeholder="Elegí" /></SelectTrigger>
                  <SelectContent>{CALIDADES.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                </Select>
              </F>
              <F label="Qué se le hizo (todo lo que hizo el taller, no solo el motivo de ingreso) *" full>
                <Textarea rows={2} placeholder="Ej: cambio de batería y reparación de capacitor en placa" value={form.rep_trabajo} onChange={e => set("rep_trabajo", e.target.value)} />
              </F>
              <F label="Qué dice el remito / orden de ingreso *" full>
                <Textarea rows={2} placeholder="Cómo ingresó: golpes, rayas, tornillos, qué funcionaba y qué no, si se avisó que se borraban los datos" value={form.rep_remito} onChange={e => set("rep_remito", e.target.value)} />
              </F>
              <F label="Presupuesto que se pasó *" full>
                <Input placeholder="Ej: $85.000 módulo OLED con colocación" value={form.rep_presupuesto} onChange={e => set("rep_presupuesto", e.target.value)} />
              </F>
              <F label="Seña: monto, cuándo y cómo pagó *">
                <Input placeholder="Ej: $42.500 el 10/11 en efectivo" value={form.rep_sena} onChange={e => set("rep_sena", e.target.value)} />
              </F>
              <F label="Saldo: monto, cuándo y cómo pagó *">
                <Input placeholder="Ej: $42.500 el 14/11 con débito" value={form.rep_saldo} onChange={e => set("rep_saldo", e.target.value)} />
              </F>

              <Seccion titulo="Estado del equipo al ingreso" />
              <p className="sm:col-span-2 text-sm text-muted-foreground">Tildá solo lo que está mal o falta.</p>
              <div className="sm:col-span-2 grid grid-cols-2 gap-2">
                {CHECK_ESTADO.map(([k, l]) => (
                  <label key={k} className="flex items-center gap-2 text-sm rounded-md border p-2 cursor-pointer">
                    <input type="checkbox" className="w-4 h-4" checked={!!form.rep_estado_checklist[k]}
                      onChange={e => set("rep_estado_checklist", { ...form.rep_estado_checklist, [k]: e.target.checked })} />{l}
                  </label>
                ))}
              </div>
              <F label="Otros detalles del estado" full>
                <Textarea rows={2} placeholder="Ej: rayón nuevo en la esquina de abajo a la derecha"
                  value={form.rep_estado_hoy} onChange={e => set("rep_estado_hoy", e.target.value)} />
              </F>
            </>
          )}

          {esProd && (
            <>
              <F label="Producto *">
                <Input placeholder="Ej: Auricular Redmi Buds 5" value={form.producto_u_orden} onChange={e => set("producto_u_orden", e.target.value)} />
              </F>
              <F label="Fecha de compra *">
                <Input type="date" max={hoyISO()} value={form.fecha_compra} onChange={e => set("fecha_compra", e.target.value)} />
              </F>
              <F label="Forma de pago *">
                <Select value={form.forma_pago} onValueChange={v => set("forma_pago", v)}>
                  <SelectTrigger><SelectValue placeholder="Elegí" /></SelectTrigger>
                  <SelectContent>{FORMAS_PAGO.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                </Select>
              </F>
              <Si label="Trae ticket o la venta aparece en el sistema" v={form.con_ticket} on={v => set("con_ticket", v)} />
              <Si label="Es un producto original (Apple, Samsung, JBL, Xiaomi, etc.)" v={form.es_original_marca}
                on={v => set("es_original_marca", v)} full />
              {form.es_original_marca && (
                <p className="sm:col-span-2 text-sm rounded-md bg-warning/10 border border-warning p-3">
                  Los productos originales se abren y se prueban con el cliente antes de que salgan del local, así que
                  <b> no tienen cambio</b>. No se lo prometas: cargá el caso igual y el encargado lo confirma.
                </p>
              )}

              <Seccion titulo="Estado del producto" />
              <SiNoPregunta label="¿Se probó antes de vender?" v={form.prod_probado_venta} on={v => set("prod_probado_venta", v)} />
              <SiNoPregunta label="¿Se vendió en liquidación o promo?" v={form.prod_liquidacion} on={v => set("prod_liquidacion", v)} />
              {form.prod_liquidacion && (
                <p className="sm:col-span-2 text-sm rounded-md bg-warning/10 border border-warning p-3">
                  Lo vendido en liquidación o promo <b>no tiene cambio</b>. No se lo digas al cliente: cargá el caso y lo confirma el encargado.
                </p>
              )}
              <SiNoPregunta label="¿Está fallado?" v={form.prod_fallado} on={v => set("prod_fallado", v)} />
              {form.prod_fallado && (
                <F label="Describí la falla *" full>
                  <Textarea rows={2} placeholder="Ej: el auricular derecho no carga" value={form.prod_falla} onChange={e => set("prod_falla", e.target.value)} />
                </F>
              )}
              <SiNoPregunta label="¿Está completo, con accesorios?" v={form.prod_completo} on={v => set("prod_completo", v)} />
              {form.prod_completo === false && (
                <p className="sm:col-span-2 text-sm rounded-md bg-warning/10 border border-warning p-3">
                  Si no está completo <b>no tiene cambio</b>. No se lo digas al cliente: cargá el caso y lo confirma el encargado.
                </p>
              )}
              <SiNoPregunta label="¿El packaging está en buen estado?" v={form.prod_packaging_ok} on={v => set("prod_packaging_ok", v)} />
              <SiNoPregunta label="¿Tiene marcas de uso?" v={form.prod_marcas_uso} on={v => set("prod_marcas_uso", v)} />
              {form.prod_marcas_uso && (
                <F label="Describí las marcas de uso *" full>
                  <Textarea rows={2} placeholder="Ej: rayas en la carcasa, cera en las gomitas" value={form.prod_marcas_desc} onChange={e => set("prod_marcas_desc", e.target.value)} />
                </F>
              )}
            </>
          )}

          {esVarios && (
            <F label="¿De qué se trata? *" full>
              <Input placeholder="Ej: consulta por una garantía, un pedido especial, un problema con un pago" value={form.tema_detalle} onChange={e => set("tema_detalle", e.target.value)} />
            </F>
          )}

          {(
            <>
              <F label={esUsoNc ? "Qué se lleva con la nota de crédito *" : esReparacion ? "Qué falla ahora (en una frase) *" : "Motivo del reclamo *"} full>
                <Textarea rows={2} placeholder={esUsoNc ? "Ej: auriculares JBL Tune 520" : esReparacion ? "Ej: la pantalla quedó sin imagen" : esVarios ? "Todo lo que haga falta para entender el caso" : "Ej: compró el modelo equivocado"} value={form.que_pasa} onChange={e => set("que_pasa", e.target.value)} />
              </F>
              {!esUsoNc && <>
              <F label={esVarios ? "Qué probamos o qué hicimos (si aplica)" : "Qué probamos en el local *"} full>
                <Textarea rows={2} placeholder="Ej: lo cargamos 30 min y probamos con otro cargador: sigue igual" value={form.que_probamos} onChange={e => set("que_probamos", e.target.value)} />
              </F>

              {esReparacion ? (
                <p className="sm:col-span-2 text-sm rounded-md bg-warning/10 border border-warning p-3">
                  El equipo pasa a <b>diagnóstico</b>: el técnico revisa si falló el repuesto o si es por mal uso.
                  No le prometas nada al cliente: decile que lo revisa el técnico y le avisamos.
                </p>
              ) : (
                <F label={esVarios ? "Qué pide el cliente (si aplica)" : "Qué pide el cliente *"}>
                  <Select value={form.que_pide} onValueChange={v => set("que_pide", v)}>
                    <SelectTrigger><SelectValue placeholder="Elegí" /></SelectTrigger>
                    <SelectContent>{QUE_PIDE.map(o => <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>)}</SelectContent>
                  </Select>
                </F>
              )}
              <Si label="Nombró Defensa del Consumidor, un abogado o las redes" v={form.amenaza_externa} on={v => set("amenaza_externa", v)} full />
              </>}

              {!esUsoNc && <div className="sm:col-span-2 space-y-2">
                <Label>
                  {esReparacion ? "Fotos del equipo como vuelve y de la orden de ingreso *"
                    : esVarios ? "Fotos (si hacen falta)" : "Fotos del producto, el packaging y el ticket *"}
                </Label>
                {esReparacion && (
                  <p className="text-sm text-muted-foreground">Sacá fotos de frente, dorso y bordes, y de cualquier marca nueva.</p>
                )}
                <label className="flex items-center justify-center gap-2 border-2 border-dashed rounded-lg p-4 cursor-pointer hover:bg-muted text-sm">
                  <Camera className="w-5 h-5" /> Sacar o elegir fotos
                  <input type="file" accept="image/*" multiple className="hidden"
                    onChange={e => { setFotos(f => [...f, ...Array.from(e.target.files || [])]); e.target.value = ""; }} />
                </label>
                {fotos.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {fotos.map((f, i) => (
                      <div key={i} className="relative">
                        <img src={URL.createObjectURL(f)} alt="" className="w-20 h-20 object-cover rounded-md border" />
                        <button type="button" onClick={() => setFotos(fotos.filter((_, j) => j !== i))}
                          className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-0.5">
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>}

              <div className="sm:col-span-2">
                <Button onClick={enviar} disabled={enviando} className="w-full h-11" size="lg">
                  {enviando ? "Guardando..." : "Guardar caso"}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------
// Reingresos: buscar la orden en el Hub y completar los datos
// ------------------------------------------------------------------
const plataAR = (n: any) => (n == null ? "" : "$" + Number(n).toLocaleString("es-AR", { maximumFractionDigits: 2 }));
const diaAR = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("es-AR") : "");
const isoDia = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-CA") : "");
const CHECK_ORDEN: Record<string, string> = {
  no_enciende: "no enciende", pantalla_rota: "pantalla rota o marcada", tapa_rota: "tapa trasera rota", golpes: "golpes",
  rayas: "rayas", humedad: "signos de humedad", bateria_hinchada: "batería hinchada", sin_bandeja: "sin bandeja SIM",
  deja_chip: "deja el chip", deja_sd: "deja tarjeta SD",
};

function datosDeOrden(o: any, f: any) {
  const ingreso = [Object.keys(CHECK_ORDEN).filter(k => o.ingreso_checklist?.[k]).map(k => CHECK_ORDEN[k]).join(", "), o.ingreso_estado]
    .filter(Boolean).join(". ");
  return {
    producto_u_orden: `${o.numero} ${[o.equipo_marca, o.equipo_modelo].filter(Boolean).join(" ")}`,
    cliente_nombre: f.cliente_nombre || o.cliente_nombre,
    cliente_telefono: f.cliente_telefono || o.cliente_telefono,
    rep_fecha_ingreso: isoDia(o.created_at),
    fecha_compra: isoDia(o.entregada_at) || f.fecha_compra,
    rep_taller: o.taller || "",
    rep_trabajo: o.trabajo_realizado || o.repuesto_desc || "",
    rep_calidad: o.calidad || "",
    rep_remito: [ingreso && `Ingresó: ${ingreso}`, `Accesorios: ${o.accesorios || "ninguno"}`, o.informe && `Informe: ${o.informe}`].filter(Boolean).join(" · "),
    rep_presupuesto: [plataAR(o.costo_final ?? o.presupuesto), o.repuesto_desc].filter(Boolean).join(" "),
    rep_sena: o.sena ? `${plataAR(o.sena)} el ${diaAR(o.sena_at)} con ${o.sena_forma_pago || "-"}` : "Sin seña",
    rep_saldo: o.saldo != null ? `${plataAR(o.saldo)} el ${diaAR(o.entregada_at)} con ${o.saldo_forma_pago || "-"}` : "",
  };
}

function BuscarOrden({ onElegir }: { onElegir: (o: any) => void }) {
  const [texto, setTexto] = useState("");
  const [res, setRes] = useState<any[] | null>(null);
  const [elegida, setElegida] = useState<string>("");
  const buscar = async () => {
    const t = texto.replace(/[,()%*]/g, " ").trim();
    let q = db.from("ordenes").select("*").order("created_at", { ascending: false }).limit(t ? 10 : 20);
    if (t) q = q.or(`numero.ilike.%${t}%,cliente_telefono.ilike.%${t}%,cliente_nombre.ilike.%${t}%`);
    else q = q.eq("estado", "entregada");
    const { data, error } = await q;
    if (error) return toast.error(`No se pudieron buscar las órdenes: ${error.message}`);
    setRes(data || []);
  };
  return (
    <div className="sm:col-span-2 space-y-2 rounded-md border p-3 bg-muted/30">
      <Label>Buscar la orden en el Hub (completa los datos sola)</Label>
      <p className="text-xs text-muted-foreground">Escribí el N°, teléfono o nombre, o tocá Buscar sin escribir para ver las últimas entregadas.</p>
      <div className="flex gap-2">
        <Input placeholder="N° de orden (0012R), teléfono o nombre" value={texto}
          onChange={e => setTexto(e.target.value)} onKeyDown={e => e.key === "Enter" && (e.preventDefault(), buscar())} />
        <Button type="button" onClick={buscar}><Search className="w-4 h-4 mr-1" />Buscar</Button>
      </div>
      {elegida && <p className="text-sm flex items-center gap-1"><CheckCircle2 className="w-4 h-4 text-success" />Datos completados con la orden {elegida}. Revisalos.</p>}
      {res && res.length === 0 && <p className="text-sm text-muted-foreground">No está en el Hub (por ejemplo, órdenes viejas del SAT): cargá los datos a mano.</p>}
      {res && res.map(o => (
        <button key={o.id} type="button" className="w-full text-left rounded-md border p-2 hover:bg-muted text-sm bg-background"
          onClick={() => { onElegir(o); setElegida(o.numero); setRes(null); }}>
          <b>{o.numero}</b> · {[o.equipo_marca, o.equipo_modelo].filter(Boolean).join(" ")} · {o.cliente_nombre} · {o.cliente_telefono}
          <span className="text-muted-foreground"> · {o.estado === "entregada" ? `entregada ${diaAR(o.entregada_at)}` : o.estado === "terminada" ? "terminada" : "en taller"}</span>
        </button>
      ))}
    </div>
  );
}

function Resultado({ caso, local, fotos, otroCaso, irACasos }: { caso: any; local?: string; fotos: File[]; otroCaso: () => void; irACasos: () => void }) {
  const ui = COLOR_UI[caso.color] ?? COLOR_UI.amarillo;
  const [avisado, setAvisado] = useState(false);
  const [cargarNC, setCargarNC] = useState(false);
  const [ncCargada, setNcCargada] = useState<any>(null);
  const mandarFrase = () =>
    abrirWhatsApp(telWhatsApp(caso.cliente_telefono), `Hola ${caso.cliente_nombre}, te escribimos de MyPhone. Tu número de caso es ${caso.numero}. ${FRASE_FIJA}`);

  return (
    <Card className={`border-2 ${ui.box}`}>
      <CardContent className="p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Badge className={ui.badge}>{ui.label}</Badge>
          <span className="font-semibold">Caso {caso.numero}</span>
        </div>

        {caso.color === "verde" && (
          <div className="space-y-2">
            {caso.tipo === "uso_nc" ? (
              <>
                <p className="text-lg font-semibold flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-success" />Podés usar la nota de crédito.</p>
                <p className="text-sm">{caso.producto_u_orden}. Quedó marcada como usada.</p>
              </>
            ) : pideDevolucion(caso) ? (
              <>
                <p className="text-lg font-semibold flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-success" />Podés hacer la nota de crédito.</p>
                <p className="text-sm">Mandá la foto de la nota de crédito al grupo de pendientes.</p>
                {ncCargada ? (
                  <p className="text-sm flex items-center gap-1"><CheckCircle2 className="w-4 h-4 text-success" />Cargada como <b>{ncCargada.numero}</b>.</p>
                ) : (
                  <Button variant="outline" onClick={() => setCargarNC(true)}>Cargar la nota de crédito emitida</Button>
                )}
                {cargarNC && <CargarNC reclamo={caso} onClose={() => setCargarNC(false)} onCargada={nc => { setNcCargada(nc); setCargarNC(false); }} />}
              </>
            ) : (
              <>
                <p className="text-lg font-semibold flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-success" />Podés hacer el cambio.</p>
                <p className="text-sm">{caso.motivo_color}. Pasá el cambio por el sistema y avisá en el grupo de pendientes con el botón de abajo.</p>
              </>
            )}
          </div>
        )}
        {caso.color === "amarillo" && (
          <div className="space-y-2">
            <p className="text-lg font-semibold">Espera resolución.</p>
            <p className="text-sm">Motivo: {caso.motivo_color}. No prometas nada. Decile al cliente:</p>
            {caso.es_original_marca && esProducto(caso) && (
              <p className="text-sm">Los originales salen probados del local: en principio no tienen cambio. Lo confirma el encargado.</p>
            )}
            {pideDevolucion(caso) && (
              <p className="text-sm">Pide devolución: no se devuelve en el momento. Si el encargado decide que corresponde, se hace con nota de crédito y la emitís vos.</p>
            )}
            {caso.prod_completo === false && (
              <p className="text-sm">Si no está completo, en principio no tiene cambio. Lo confirma el encargado.</p>
            )}
            <p className="text-base font-medium bg-background rounded-md p-3">"{FRASE_FIJA}"</p>
          </div>
        )}
        {caso.color === "rojo" && (
          <div className="space-y-2">
            <p className="text-lg font-semibold">Espera resolución.</p>
            <p className="text-sm">Motivo: {caso.motivo_color}. No expliques, no discutas y no mandes otros mensajes. Decile solamente:</p>
            <p className="text-base font-medium bg-background rounded-md p-3">"{FRASE_FIJA}"</p>
          </div>
        )}

        {caso.color !== "verde" && (
          <div className="space-y-2">
            <CartelHorario />
            {caso.vence_at && <p className="text-sm"><b>Plazo para resolverlo:</b> {fecha(caso.vence_at)}</p>}
          </div>
        )}

        <div className={`rounded-md border-2 p-3 space-y-2 ${avisado ? "border-success bg-background" : "border-destructive bg-background"}`}>
          {avisado ? (
            <p className="font-semibold flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-success" />Avisado al grupo de pendientes.</p>
          ) : (
            <>
              <p className="font-semibold">Obligatorio: avisá en el grupo de pendientes de tu local.</p>
              {caso.color !== "verde" && (
                <p className="text-sm">Cuando el encargado lo resuelva, lo vas a ver en la pestaña Casos y vas a tener que avisar la resolución.</p>
              )}
              <p className="text-sm text-muted-foreground">
                Abrí el resumen, copialo y pegalo en el grupo de pendientes junto con las fotos.
              </p>
              <BotonesGrupo caso={caso} local={local} files={async () => fotos} onAvisado={() => setAvisado(true)} />
            </>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {caso.color !== "verde" && (
            <Button variant="secondary" onClick={mandarFrase}><MessageCircle className="w-4 h-4 mr-1" />Mandar la frase al cliente</Button>
          )}
          <Button variant="outline" onClick={irACasos}>Ver casos</Button>
          <Button onClick={otroCaso} disabled={!avisado}>Cargar otro caso</Button>
        </div>
        {!avisado && <p className="text-xs text-muted-foreground">Para cargar otro caso, primero avisá al grupo.</p>}
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------------
// 2. Lista de casos
// ------------------------------------------------------------------
function ListaCasos({ puedeGestionar, esAdmin, recarga, resueltos = false }: { puedeGestionar: boolean; esAdmin?: boolean; recarga: number; resueltos?: boolean }) {
  const esNuevo = useEsNuevo("pendientes");
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtroColor, setFiltroColor] = useState<string>("todos");
  const [q, setQ] = useState("");
  const [abierto, setAbierto] = useState<any>(null);

  const sesion = useSesion();
  const load = async () => {
    setLoading(true);
    let query = db.from("reclamos").select("*").order("created_at", { ascending: false }).limit(300);
    // Solapa Casos: solo los que no están resueltos · Solapa Resueltos: solo los resueltos
    query = resueltos ? query.eq("estado", "resuelto") : query.neq("estado", "resuelto");
    if (sesion.modo === "local") query = query.eq("sucursal_id", sesion.sucursal_id);
    const { data, error } = await query;
    setLoading(false);
    if (error) return toast.error(error.message);
    setItems(await conNombreLocal(data || []));
  };
  useEffect(() => { load(); }, [resueltos, recarga]);

  const visibles = useMemo(() => {
    const t = q.trim().toLowerCase();
    const peso = (r: any) => (r.color === "rojo" ? 0 : estaAtrasado(r) ? 1 : r.color === "amarillo" ? 2 : 3);
    return items
      .filter(r => filtroColor === "todos" || r.color === filtroColor)
      .filter(r => !t || [r.numero, r.cliente_nombre, r.cliente_telefono, r.producto_u_orden].some((x: string) => (x || "").toLowerCase().includes(t)))
      .sort((a, b) => peso(a) - peso(b) || (a.created_at < b.created_at ? 1 : -1));
  }, [items, filtroColor, q]);

  const cuenta = (c: string) => items.filter(r => r.color === c).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        {["todos", "rojo", "amarillo", "verde"].map(c => (
          <Button key={c} size="sm" variant={filtroColor === c ? "default" : "outline"} onClick={() => setFiltroColor(c)}>
            {c === "todos" ? "Todos" : `${COLOR_UI[c].label} (${cuenta(c)})`}
          </Button>
        ))}
        <div className="flex items-center gap-2 ml-auto text-sm">
          <Button size="sm" variant="ghost" onClick={load}><RefreshCw className="w-4 h-4" /></Button>
        </div>
      </div>
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
        <Input className="pl-9" placeholder="Buscar por N° de caso, cliente, teléfono o producto" value={q} onChange={e => setQ(e.target.value)} />
      </div>

      {loading ? <p className="text-muted-foreground">Cargando...</p> :
        visibles.length === 0 ? <p className="text-muted-foreground text-center py-8">No hay casos {resueltos ? "resueltos" : "abiertos"}.</p> :
          <div className="space-y-2">
            {visibles.map(r => {
              const ui = COLOR_UI[r.color] ?? COLOR_UI.amarillo;
              const atrasado = estaAtrasado(r);
              return (
                <Card key={r.id} className={`cursor-pointer hover:shadow-md border-l-4 ${ui.box}`} onClick={() => setAbierto(r)}>
                  <CardContent className="p-3 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={ui.badge}>{ui.label}</Badge>
                      <span className="font-semibold">{r.numero}</span>
                      {esNuevo(r.created_at, r.updated_at) && <Badge className="bg-destructive text-destructive-foreground">Nuevo</Badge>}
                      <span className="text-sm text-muted-foreground">{r.sucursal_nombre}</span>
                      <Badge variant="outline">{ESTADOS[r.estado]}</Badge>
                      {atrasado && <Badge className="bg-destructive text-destructive-foreground"><Clock className="w-3 h-3 mr-1" />Atrasado</Badge>}
                      {!r.avisado_grupo_at && <Badge variant="outline" className="border-destructive text-destructive">Sin avisar al grupo</Badge>}
                      {faltaAvisarResolucion(r) && <Badge className="bg-destructive text-destructive-foreground">Resuelto: avisar al grupo</Badge>}
                    </div>
                    <div className="text-sm"><b>{r.cliente_nombre}</b> · {temaDe(r.tipo)}{r.producto_u_orden ? ` · ${r.producto_u_orden}` : r.tema_detalle ? ` · ${r.tema_detalle}` : ""}</div>
                    <div className="text-sm text-muted-foreground">{r.que_pasa}</div>
                    {r.estado === "resuelto" && r.resolucion && <div className="text-sm"><b>Resolución:</b> {r.resolucion}</div>}
                    <div className="text-xs text-muted-foreground">{fecha(r.created_at)} · {r.motivo_color}{r.responsable ? ` · lo tiene ${r.responsable}` : ""}</div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
      }

      {abierto && (
        <DetalleCaso caso={abierto} puedeGestionar={puedeGestionar} esAdmin={esAdmin} onClose={() => { setAbierto(null); load(); }} onGuardado={load} />
      )}
    </div>
  );
}

function faltaAvisarResolucion(r: any) {
  return r.estado === "resuelto" && r.color !== "verde" && !r.avisado_resolucion_at;
}

function estaAtrasado(r: any) {
  return r.estado !== "resuelto" && r.vence_at && new Date(r.vence_at) < new Date();
}

// ------------------------------------------------------------------
// 3. Detalle de un caso
// ------------------------------------------------------------------
function DetalleCaso({ caso: casoInicial, puedeGestionar, esAdmin, onClose, onGuardado }: { caso: any; puedeGestionar: boolean; esAdmin?: boolean; onClose: () => void; onGuardado: () => void }) {
  const { nombre } = useSesion();
  const [caso, setCaso] = useState<any>(casoInicial);
  const [eventos, setEventos] = useState<any[]>([]);
  const [urls, setUrls] = useState<string[]>([]);
  const [comentario, setComentario] = useState("");
  const [g, setG] = useState({
    estado: caso.estado,
    color: caso.color,
    resolucion: caso.resolucion || "",
    nota_credito_nro: caso.nota_credito_nro || "",
  });
  const [guardando, setGuardando] = useState(false);
  const [avisadoAt, setAvisadoAt] = useState<string | null>(caso.avisado_grupo_at);
  const [avisadoResAt, setAvisadoResAt] = useState<string | null>(caso.avisado_resolucion_at);
  const [cargarNC, setCargarNC] = useState(false);
  const [ncNro, setNcNro] = useState("");
  const [ncUso, setNcUso] = useState<any>(null);
  const leerNcUso = () => {
    if (!caso.nc_id) return;
    db.from("notas_credito").select("*").eq("id", caso.nc_id).single()
      .then(async ({ data }: any) => data && setNcUso((await conNombreLocal([data]))[0]));
  };
  useEffect(leerNcUso, [caso.nc_id]);
  const marcarNcUsada = async () => {
    const { error } = await db.rpc("nc_marcar_usada", { p_id: caso.nc_id, p_reclamo: caso.id });
    if (error) return toast.error(error.message);
    toast.success("Nota de crédito marcada como usada");
    leerNcUso();
  };

  // Descarga las fotos del caso para poder compartirlas en el grupo
  const archivosFotos = async () =>
    Promise.all(urls.map(async (u, i) => {
      const blob = await (await fetch(u)).blob();
      return new File([blob], `foto-${i + 1}.jpg`, { type: blob.type || "image/jpeg" });
    }));

  const cargarEventos = async () => {
    const { data } = await db.from("reclamos_eventos").select("*").eq("reclamo_id", caso.id).order("created_at");
    setEventos(data || []);
  };
  useEffect(() => {
    cargarEventos();
    if (caso.fotos?.length) {
      urlsFotos(caso.fotos).then(setUrls);
    }
  }, [caso.id]);

  const comentar = async () => {
    if (!comentario.trim()) return;
    const { error } = await db.from("reclamos_eventos").insert({ reclamo_id: caso.id, tipo: "comentario", texto: comentario.trim(), autor: nombre });
    if (error) return toast.error(error.message);
    setComentario("");
    cargarEventos();
  };

  const guardar = async (extra: Record<string, any> = {}) => {
    if (g.estado === "resuelto" && !g.resolucion.trim()) return toast.error("Escribí qué se resolvió antes de cerrar el caso");
    setGuardando(true);
    const { error } = await db.from("reclamos").update({ ...g, responsable: caso.responsable || nombre, modificado_por: nombre, ...extra }).eq("id", caso.id);
    setGuardando(false);
    if (error) return toast.error(error.message);
    const { data: nuevo } = await db.from("reclamos").select("*").eq("id", caso.id).single();
    if (nuevo) setCaso((await conNombreLocal([nuevo]))[0]);
    await cargarEventos();
    toast.success(`Caso ${caso.numero} actualizado. Mandá el resumen al grupo.`);
    onGuardado();
  };

  const [verResumen, setVerResumen] = useState(false);
  const copiarResumen = async () => {
    await copiarTexto(textoResumen(caso, eventos));
    toast.success("Resumen copiado: pegalo en el grupo de pendientes");
  };

  const autorizarNC = () => guardar({ nota_credito_autorizada_por: nombre || "encargado" });

  const mandarFrase = () =>
    abrirWhatsApp(telWhatsApp(caso.cliente_telefono), `Hola ${caso.cliente_nombre}, te escribimos de MyPhone. Tu número de caso es ${caso.numero}. ${FRASE_FIJA}`);

  const ui = COLOR_UI[caso.color] ?? COLOR_UI.amarillo;

  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <Badge className={ui.badge}>{ui.label}</Badge> {caso.numero}
            <span className="text-sm font-normal text-muted-foreground">{caso.sucursal_nombre} · {ESTADOS[caso.estado]}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <p className="text-muted-foreground">{caso.motivo_color}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            <Dato l="Cliente" v={`${caso.cliente_nombre} · ${caso.cliente_telefono}`} />
            <Dato l="Vendedor" v={caso.atendido_por} />
            <Dato l="Tema" v={temaDe(caso.tipo)} />
            {caso.tema_detalle && <Dato l="De qué se trata" v={caso.tema_detalle} />}
            {caso.tipo === "reparacion" ? (
              <>
                <Dato l="Orden y equipo" v={caso.producto_u_orden} />
                <Dato l="Ingresó" v={fechaCorta(caso.rep_fecha_ingreso)} />
                <Dato l="Se entregó" v={fechaCorta(caso.fecha_compra)} />
                <Dato l="Taller" v={caso.rep_taller || "—"} />
                <Dato l="Repuesto" v={caso.rep_calidad || "—"} />
                <Dato l="Presupuesto" v={caso.rep_presupuesto || "—"} />
                <Dato l="Seña" v={caso.rep_sena || "—"} />
                <Dato l="Saldo" v={caso.rep_saldo || "—"} />
                <Dato l="Estado al ingreso" v={estadoIngresoTexto(caso) || labelDe(ESTADOS_TODOS, caso.estado_producto)} />
              </>
            ) : esProducto(caso) ? (
              <>
                <Dato l="Producto" v={caso.producto_u_orden} />
                <Dato l="Compró" v={fechaCorta(caso.fecha_compra)} />
                <Dato l="Pagó con" v={caso.forma_pago} />
                <Dato l="Ticket" v={caso.con_ticket ? "Sí" : "No"} />
                <Dato l="Original" v={caso.es_original_marca ? "Sí" : "No"} />
                {caso.prod_fallado != null ? (
                  <>
                    <Dato l="Fallado" v={siNo(caso.prod_fallado) + (caso.prod_fallado && caso.prod_falla ? ` (${caso.prod_falla})` : "")} />
                    <Dato l="Completo con accesorios" v={siNo(caso.prod_completo)} />
                    <Dato l="Packaging en buen estado" v={siNo(caso.prod_packaging_ok)} />
                    <Dato l="Marcas de uso" v={siNo(caso.prod_marcas_uso) + (caso.prod_marcas_uso && caso.prod_marcas_desc ? ` (${caso.prod_marcas_desc})` : "")} />
                    {caso.prod_liquidacion != null && <Dato l="Liquidación o promo" v={siNo(caso.prod_liquidacion)} />}
                    {caso.prod_probado_venta != null && <Dato l="Se probó antes de vender" v={siNo(caso.prod_probado_venta)} />}
                  </>
                ) : (
                  <Dato l="Estado del producto" v={labelDe(ESTADOS_TODOS, caso.estado_producto)} />
                )}
              </>
            ) : null}
            {caso.que_pide && <Dato l="Pide" v={labelDe(QUE_PIDE_TODOS, caso.que_pide)} />}
            {caso.amenaza_externa && <Dato l="Atención" v="Nombró Defensa del Consumidor, abogado o redes" />}
            <Dato l="Creado" v={fecha(caso.created_at)} />
            <Dato l="Vence" v={fecha(caso.vence_at)} />
          </div>
          {caso.tipo === "reparacion" && (
            <>
              <div><b>Qué se le hizo:</b> {caso.rep_trabajo || "—"}</div>
              <div><b>Remito de ingreso:</b> {caso.rep_remito || "—"}</div>
            </>
          )}
          <div><b>{caso.tipo === "reparacion" ? "Qué falla ahora" : caso.tipo === "uso_nc" ? "Qué se lleva" : "Motivo del reclamo"}:</b> {caso.que_pasa}</div>
          {caso.que_probamos && <div><b>Qué probamos:</b> {caso.que_probamos}</div>}
          {caso.resolucion && <div><b>Resolución:</b> {caso.resolucion}</div>}
          {caso.nota_credito_autorizada_por && !caso.nota_credito_nro && !ncNro && (
            <div className="rounded-md border border-success bg-success/10 p-3 space-y-2">
              <p><b>Corresponde nota de crédito.</b> El local la emite en el sistema por el total, le avisa al cliente y la carga acá con la foto.</p>
              <Button size="sm" variant="outline" onClick={() => setCargarNC(true)}>Cargar la nota de crédito emitida</Button>
            </div>
          )}
          {caso.nota_credito_autorizada_por && (
            <div><b>Corresponde nota de crédito:</b> decidió {caso.nota_credito_autorizada_por}{(ncNro || caso.nota_credito_nro) ? ` · ${ncNro || caso.nota_credito_nro}` : ""}</div>
          )}
          {caso.tipo === "uso_nc" && ncUso && (
            <div className="rounded-md border p-3 space-y-2">
              <div><b>Nota de crédito:</b> {ncUso.numero} · ${fmtMonto(ncUso.monto)} · {ncUso.sucursal_nombre} · {NC_ESTADOS[ncUso.estado]}</div>
              {puedeGestionar && ncUso.estado !== "usada" && (
                <Button size="sm" variant="outline" onClick={marcarNcUsada}>Marcar {ncUso.numero} como usada</Button>
              )}
            </div>
          )}
          {cargarNC && <CargarNC reclamo={caso} onClose={() => setCargarNC(false)} onCargada={nc => { setNcNro(nc.numero); setCargarNC(false); onGuardado(); }} />}

          {urls.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {urls.map(u => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" className="w-24 h-24 object-cover rounded-md border" /></a>)}
            </div>
          )}

          {avisadoAt ? (
            <p className="text-sm flex items-center gap-1"><CheckCircle2 className="w-4 h-4 text-success" />Avisado al grupo {fecha(avisadoAt)}{caso.avisado_por ? ` por ${caso.avisado_por}` : ""}</p>
          ) : (
            <div className="rounded-md border-2 border-destructive p-3 space-y-2">
              <p className="font-semibold">Este caso todavía no se avisó al grupo de pendientes.</p>
              <BotonesGrupo caso={caso} files={archivosFotos} onAvisado={() => setAvisadoAt(new Date().toISOString())} />
            </div>
          )}

          {caso.estado === "resuelto" && caso.color !== "verde" && (
            avisadoResAt ? (
              <p className="text-sm flex items-center gap-1"><CheckCircle2 className="w-4 h-4 text-success" />Resolución avisada al grupo {fecha(avisadoResAt)}{caso.avisado_resolucion_por ? ` por ${caso.avisado_resolucion_por}` : ""}</p>
            ) : (
              <div className="rounded-md border-2 border-destructive p-3 space-y-2">
                <p className="font-semibold">Caso resuelto: avisá en el grupo de pendientes qué se hizo.</p>
                {caso.resolucion && <p className="text-sm"><b>Resolución:</b> {caso.resolucion}</p>}
                <BotonesGrupo caso={caso} files={async () => []} momento="resolucion" texto={() => textoResumen(caso, eventos)}
                  onAvisado={() => { setAvisadoResAt(new Date().toISOString()); onGuardado(); }} />
              </div>
            )
          )}

          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={mandarFrase}><MessageCircle className="w-4 h-4 mr-1" />Mandar la frase fija al cliente</Button>
            {puedeGestionar && caso.color !== "verde" && (
              <Button size="sm" variant="outline" onClick={() => setVerResumen(true)}>
                <Send className="w-4 h-4 mr-1" />Resumen para el grupo
              </Button>
            )}
          </div>

          {puedeGestionar && (
            <Card className="bg-muted/40">
              <CardContent className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <F label="Estado">
                  <Select value={g.estado} onValueChange={v => setG({ ...g, estado: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(ESTADOS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
                  </Select>
                </F>
                <F label="Color">
                  <Select value={g.color} onValueChange={v => setG({ ...g, color: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(COLOR_UI).map(([v, c]) => <SelectItem key={v} value={v}>{c.label}</SelectItem>)}</SelectContent>
                  </Select>
                </F>
                <F label="Qué se decidió / qué se le dijo al cliente" full>
                  <Textarea rows={2} value={g.resolucion} onChange={e => setG({ ...g, resolucion: e.target.value })} />
                </F>
                <div className="sm:col-span-2 flex flex-wrap gap-2">
                  <Button onClick={() => guardar()} disabled={guardando}>Guardar</Button>
                  {pideDevolucion(caso) && !caso.nota_credito_autorizada_por && (
                    <Button variant="outline" onClick={autorizarNC} disabled={guardando}>Corresponde nota de crédito</Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="border-primary/40">
            <CardContent className="p-3 space-y-2">
              <h3 className="font-semibold">Resumen del caso</h3>
              <p className="text-xs text-muted-foreground">
                Cuenta todo lo que pasó, listo para mandar al grupo de pendientes. Se actualiza solo con cada cambio o comentario.
              </p>
              <pre className="whitespace-pre-wrap text-xs bg-muted rounded-md p-3 font-sans max-h-64 overflow-y-auto">{textoResumen(caso, eventos)}</pre>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={copiarResumen}><Send className="w-4 h-4 mr-1" />Copiar resumen</Button>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-2">
            <h3 className="font-semibold">Historial</h3>
            {eventos.map(e => (
              <div key={e.id} className="border-l-2 pl-3">
                <div className="text-xs text-muted-foreground">{fecha(e.created_at)} · {e.autor}</div>
                <div>{e.texto}</div>
              </div>
            ))}
            <div className="flex gap-2">
              <Input placeholder="Agregar un comentario" value={comentario} onChange={e => setComentario(e.target.value)}
                onKeyDown={e => e.key === "Enter" && comentar()} />
              <Button size="icon" onClick={comentar}><Send className="w-4 h-4" /></Button>
            </div>
          </div>
          {esAdmin && (
            <div className="border-t pt-3 flex justify-end">
              <Button variant="destructive" size="sm" onClick={async () => {
                if (!confirm(`¿Estás seguro/a de que querés borrar el caso ${caso.numero}?\n\nSe borra con todo su historial (y la nota de crédito que haya generado, si no se usó). No se puede deshacer.`)) return;
                const { error } = await db.rpc("reclamos_borrar", { p_id: caso.id });
                if (error) return toast.error(error.message);
                toast.success(`Caso ${caso.numero} borrado`);
                onClose();
              }}><Trash2 className="w-4 h-4 mr-1" />Borrar caso</Button>
            </div>
          )}
        </div>
      </DialogContent>
      {verResumen && (
        <ResumenGrupo titulo={`Resumen del caso ${caso.numero}`} texto={textoResumen(caso, eventos)} onClose={() => setVerResumen(false)} />
      )}
    </Dialog>
  );
}

// ------------------------------------------------------------------
// 4. Resumen diario para Vanesa + ajustes
// ------------------------------------------------------------------
function Resumen({ esAdmin }: { esAdmin: boolean }) {
  const [casos, setCasos] = useState<any[]>([]);
  const [config, setConfig] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [{ data: c }, { data: cfg }] = await Promise.all([
      db.from("reclamos_abiertos").select("*"),
      db.from("reclamos_config").select("*").order("clave"),
    ]);
    setCasos(c || []);
    setConfig(cfg || []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const paraVanesa = casos
    .filter(r => r.color === "rojo" || r.atrasado)
    .sort((a, b) => (a.sucursal_nombre || "").localeCompare(b.sucursal_nombre || "") || b.horas_abierto - a.horas_abierto);
  const telefono = config.find(c => c.clave === "telefono_resumen")?.valor || "";

  const texto = () => {
    const hoy = new Date().toLocaleDateString("es-AR");
    if (paraVanesa.length === 0) return `Resumen de reclamos ${hoy}\n\nNo hay casos rojos ni atrasados.`;
    const porLocal: Record<string, any[]> = {};
    paraVanesa.forEach(r => (porLocal[r.sucursal_nombre || "Sin local"] ||= []).push(r));
    const bloques = Object.entries(porLocal).map(([local, rs]) =>
      `*${local}*\n` + rs.map(r =>
        `- ${r.numero} ${r.color === "rojo" ? "ROJO" : "atrasado"} · ${r.producto_u_orden} · ${r.que_pasa} · ${ESTADOS[r.estado]} · ${r.horas_abierto} hs`
      ).join("\n"));
    return `Resumen de reclamos ${hoy}\n${paraVanesa.length} casos para ver (rojos y atrasados)\n\n${bloques.join("\n\n")}`;
  };

  const enviar = () => {
    if (!telefono) return toast.error("Falta cargar el WhatsApp del resumen en Ajustes");
    abrirWhatsApp(telefono, texto());
  };
  const copiar = async () => {
    await navigator.clipboard.writeText(texto());
    toast.success("Resumen copiado");
  };

  const guardarConfig = async (clave: string, valor: string) => {
    const { error } = await db.from("reclamos_config").update({ valor }).eq("clave", clave);
    if (error) return toast.error(error.message);
    toast.success("Ajuste guardado");
    load();
  };

  if (loading) return <p className="text-muted-foreground">Cargando...</p>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat n={casos.filter(r => r.color === "rojo").length} l="Rojos" cls="text-destructive" />
        <Stat n={casos.filter(r => r.color === "amarillo").length} l="Amarillos" cls="text-warning-foreground" />
        <Stat n={casos.filter(r => r.atrasado).length} l="Atrasados" cls="text-destructive" />
      </div>

      <Card>
        <CardHeader><CardTitle>Resumen de las 19 hs</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <pre className="whitespace-pre-wrap text-sm bg-muted rounded-md p-3 font-sans">{texto()}</pre>
          <div className="flex flex-wrap gap-2">
            <Button onClick={enviar}><MessageCircle className="w-4 h-4 mr-1" />Mandar por WhatsApp</Button>
            <Button variant="outline" onClick={copiar}>Copiar</Button>
            <Button variant="ghost" onClick={load}><RefreshCw className="w-4 h-4" /></Button>
          </div>
        </CardContent>
      </Card>


      {esAdmin && (
        <Card>
          <CardHeader><CardTitle>Ajustes del semáforo</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {config.map(c => <AjusteFila key={c.clave} c={c} onGuardar={guardarConfig} />)}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function AjusteFila({ c, onGuardar }: { c: any; onGuardar: (clave: string, valor: string) => void }) {
  const [v, setV] = useState(c.valor);
  return (
    <div className="flex flex-col sm:flex-row sm:items-end gap-2">
      <div className="flex-1 space-y-1">
        <Label>{c.descripcion}</Label>
        <Input value={v} onChange={e => setV(e.target.value)} />
      </div>
      <Button variant="outline" disabled={v === c.valor} onClick={() => onGuardar(c.clave, v)}>Guardar</Button>
    </div>
  );
}

// ------------------------------------------------------------------
// Piezas chicas
// ------------------------------------------------------------------
// ------------------------------------------------------------------
// 5. Notas de crédito
// ------------------------------------------------------------------
const NC_ESTADOS: Record<string, string> = { pendiente: "Pendiente de autorizar", autorizada: "Disponible", usada: "Usada" };
const NC_BADGE: Record<string, string> = {
  pendiente: "bg-warning text-warning-foreground",
  autorizada: "bg-success text-success-foreground",
  usada: "bg-muted text-muted-foreground",
};
const fmtMonto = (n: any) => Number(n || 0).toLocaleString("es-AR", { maximumFractionDigits: 2 });
// Saca caracteres que rompen la búsqueda
const limpiarBusqueda = (t: string) => t.replace(/[,()%*]/g, " ").trim();

async function buscarNotas(texto: string) {
  const t = limpiarBusqueda(texto);
  let q = db.from("notas_credito").select("*").order("created_at", { ascending: false }).limit(t ? 15 : 100);
  if (!t) q = q.eq("estado", "autorizada");
  if (t) {
    const num = t.toUpperCase().replace(/^NC-?\s*/, "");
    if (/^\d{1,5}$/.test(num)) q = q.or(`numero.eq.NC-${num.padStart(4, "0")},cliente_telefono.ilike.%${num}%`);
    else q = q.or(`numero.ilike.%${t}%,cliente_nombre.ilike.%${t}%,cliente_telefono.ilike.%${t}%`);
  }
  const { data, error } = await q;
  if (error) { toast.error(`No se pudieron leer las notas de crédito: ${error.message}`); return []; }
  return conNombreLocal(data || []);
}

function NcFila({ nc }: { nc: any }) {
  return (
    <div className="space-y-0.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{nc.numero}</span>
        <Badge className={NC_BADGE[nc.estado]}>{NC_ESTADOS[nc.estado]}</Badge>
        {nc.es_vieja && <Badge variant="outline">Vieja</Badge>}
        <span className="font-semibold">${fmtMonto(nc.monto)}</span>
      </div>
      <div className="text-sm"><b>{nc.cliente_nombre}</b> · {nc.cliente_telefono} · {nc.sucursal_nombre || "-"}</div>
      <div className="text-xs text-muted-foreground">{nc.motivo} · cargada {fecha(nc.created_at)}{nc.cargada_por ? ` por ${nc.cargada_por}` : ""}</div>
    </div>
  );
}

// Buscador de notas de crédito para el tema "Uso de nota de crédito"
function BuscarNC({ sucursalId, elegida, onElegir }: { sucursalId: string; elegida: any; onElegir: (nc: any) => void }) {
  const [texto, setTexto] = useState("");
  const [res, setRes] = useState<any[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const buscar = async () => {
    setBuscando(true);
    setRes(await buscarNotas(texto));
    setBuscando(false);
  };

  if (elegida) {
    const otroLocal = sucursalId && String(elegida.sucursal_id) !== String(sucursalId);
    const aviso = elegida.estado === "usada" ? `Ya se usó el ${fecha(elegida.usada_at)}: va a salir amarillo.`
      : otroLocal ? `Es de otro local (${elegida.sucursal_nombre}): va a salir amarillo y espera resolución.`
      : "Está disponible y es de este local: va a salir verde.";
    const ok = elegida.estado === "autorizada" && !otroLocal;
    return (
      <div className={`sm:col-span-2 rounded-md border-2 p-3 space-y-2 ${ok ? "border-success bg-success/10" : "border-warning bg-warning/10"}`}>
        <NcFila nc={elegida} />
        <p className="text-sm font-medium">{aviso}</p>
        <Button size="sm" variant="outline" onClick={() => onElegir(null)}>Elegir otra</Button>
      </div>
    );
  }
  return (
    <div className="sm:col-span-2 space-y-2">
      <Label>Nota de crédito *</Label>
      <p className="text-xs text-muted-foreground">Tocá Buscar sin escribir para ver todas las disponibles.</p>
      <div className="flex gap-2">
        <Input placeholder="N° (NC-0001), nombre o teléfono del cliente" value={texto}
          onChange={e => setTexto(e.target.value)} onKeyDown={e => e.key === "Enter" && buscar()} />
        <Button type="button" onClick={buscar} disabled={buscando}><Search className="w-4 h-4 mr-1" />Buscar</Button>
      </div>
      {res && res.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No se encontró. Si es una nota de crédito vieja, cargala primero en la pestaña <b>Notas de crédito</b> con su foto.
        </p>
      )}
      {res && res.map(nc => (
        <button key={nc.id} type="button" onClick={() => onElegir(nc)}
          className="w-full text-left rounded-md border p-3 hover:bg-muted">
          <NcFila nc={nc} />
        </button>
      ))}
    </div>
  );
}

// Carga de una nota de crédito emitida en el sistema (con foto)
function CargarNC({ reclamo, onClose, onCargada }: { reclamo?: any; onClose: () => void; onCargada: (nc: any) => void }) {
  const { user } = useAuth();
  const sesion = useSesion();
  const [locales, setLocales] = useState<Local[]>([]);
  const [f, setF] = useState({
    sucursal_id: String(reclamo?.sucursal_id ?? (sesion.modo === "local" ? sesion.sucursal_id : "") ?? ""),
    cliente_nombre: reclamo?.cliente_nombre ?? "",
    cliente_telefono: reclamo?.cliente_telefono ?? "",
    monto: "",
    motivo: reclamo ? `Caso ${reclamo.numero}: ${reclamo.tipo === "reparacion" ? "reingreso de reparación" : "devolución"}` : "",
    nro_sistema: "",
    es_vieja: false,
  });
  const [foto, setFoto] = useState<File | null>(null);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { cargarLocales().then(setLocales); }, []);
  const set = (k: keyof typeof f, v: any) => setF(x => ({ ...x, [k]: v }));
  const elegirLocal = sesion.modo === "encargado" && !reclamo;

  const guardar = async () => {
    const falta: string[] = [];
    const monto = Number(String(f.monto).replace(/\./g, "").replace(",", "."));
    if (!f.sucursal_id) falta.push("local");
    if (!f.cliente_nombre.trim()) falta.push("nombre del cliente");
    if (f.cliente_telefono.replace(/\D/g, "").length < 8) falta.push("teléfono del cliente");
    if (!(monto > 0)) falta.push("monto");
    if (!f.motivo.trim()) falta.push("motivo");
    if (!foto) falta.push("foto de la nota de crédito");
    if (falta.length) return toast.error(`Falta completar: ${falta.join(", ")}`);
    setGuardando(true);
    try {
      const blob = await comprimirImagen(foto!);
      const ruta = await subirFoto(blob, `nc/${f.sucursal_id}/${Date.now()}.jpg`);
      const { data, error } = await db.from("notas_credito").insert({
        sucursal_id: Number(f.sucursal_id),
        cliente_nombre: f.cliente_nombre.trim(),
        cliente_telefono: f.cliente_telefono.trim(),
        monto,
        motivo: f.motivo.trim(),
        nro_sistema: f.nro_sistema.trim() || null,
        es_vieja: !reclamo && f.es_vieja,
        reclamo_id: reclamo?.id ?? null,
        foto: ruta,
        cargada_por: sesion.nombre,
        user_id: user?.id,
      }).select("*").single();
      if (error) throw new Error(error.message);
      toast.success(`Nota de crédito cargada: ${data.numero} (${NC_ESTADOS[data.estado]})`);
      onCargada(data);
    } catch (e: any) {
      toast.error(e.message || "No se pudo cargar la nota de crédito");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Cargar nota de crédito{reclamo ? ` del caso ${reclamo.numero}` : ""}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {elegirLocal && (
            <F label="Local *" full>
              <Select value={f.sucursal_id} onValueChange={v => set("sucursal_id", v)}>
                <SelectTrigger><SelectValue placeholder="Elegí el local" /></SelectTrigger>
                <SelectContent>{locales.map(l => <SelectItem key={l.id} value={l.id}>{l.nombre}</SelectItem>)}</SelectContent>
              </Select>
            </F>
          )}
          <F label="Nombre del cliente *"><Input value={f.cliente_nombre} onChange={e => set("cliente_nombre", e.target.value)} /></F>
          <F label="Teléfono del cliente *"><Input inputMode="tel" value={f.cliente_telefono} onChange={e => set("cliente_telefono", e.target.value)} /></F>
          <F label="Monto *"><Input inputMode="decimal" placeholder="Ej: 15000" value={f.monto} onChange={e => set("monto", e.target.value)} /></F>
          <F label="N° en el sistema (si figura)"><Input value={f.nro_sistema} onChange={e => set("nro_sistema", e.target.value)} /></F>
          <F label="Motivo *" full><Input placeholder="Ej: devolución de auriculares" value={f.motivo} onChange={e => set("motivo", e.target.value)} /></F>
          {!reclamo && (
            <Si label="Es una nota de crédito vieja (emitida antes de usar la app)" v={f.es_vieja} on={v => set("es_vieja", v)} full />
          )}
          <div className="sm:col-span-2 space-y-2">
            <Label>Foto de la nota de crédito *</Label>
            <label className="flex items-center justify-center gap-2 border-2 border-dashed rounded-lg p-4 cursor-pointer hover:bg-muted text-sm">
              <Camera className="w-5 h-5" /> {foto ? "Cambiar foto" : "Sacar o elegir foto"}
              <input type="file" accept="image/*" className="hidden" onChange={e => { setFoto(e.target.files?.[0] || null); e.target.value = ""; }} />
            </label>
            {foto && <img src={URL.createObjectURL(foto)} alt="" className="w-24 h-24 object-cover rounded-md border" />}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          La nota de crédito queda lista para usar.
        </p>
        <div className="flex gap-2">
          <Button onClick={guardar} disabled={guardando}>{guardando ? "Guardando..." : "Guardar nota de crédito"}</Button>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Pestaña "Notas de crédito"
function NotasCredito({ puedeGestionar, recarga }: { puedeGestionar: boolean; recarga: number }) {
  const sesion = useSesion();
  const [filtro, setFiltro] = useState("autorizada");
  const [soloLocal, setSoloLocal] = useState(!puedeGestionar);
  const [texto, setTexto] = useState("");
  const [lista, setLista] = useState<any[]>([]);
  const [cargando, setCargando] = useState(false);
  const [cargar, setCargar] = useState(false);
  const [r, setR] = useState(0);

  useEffect(() => {
    setCargando(true);
    let q = db.from("notas_credito").select("*").order("created_at", { ascending: false }).limit(200);
    if (filtro !== "todas") q = q.eq("estado", filtro);
    if (soloLocal && sesion.sucursal_id) q = q.eq("sucursal_id", sesion.sucursal_id);
    const t = limpiarBusqueda(texto);
    if (t) {
      const num = t.toUpperCase().replace(/^NC-?\s*/, "");
      if (/^\d{1,5}$/.test(num)) q = q.or(`numero.eq.NC-${num.padStart(4, "0")},cliente_telefono.ilike.%${num}%`);
      else q = q.or(`numero.ilike.%${t}%,cliente_nombre.ilike.%${t}%,cliente_telefono.ilike.%${t}%`);
    }
    q.then(async ({ data, error }: any) => {
      if (error) toast.error(`No se pudieron leer las notas de crédito: ${error.message}`);
      setLista(await conNombreLocal(data || []));
      setCargando(false);
    });
  }, [filtro, soloLocal, texto, recarga, r]);

  const verFoto = async (ruta: string) => {
    const [url] = await urlsFotos([ruta]);
    if (!url) return toast.error("No se pudo abrir la foto (puede que ya se haya borrado)");
    window.open(url, "_blank", "noopener,noreferrer");
  };
  const marcarUsada = async (id: number) => {
    const { error } = await db.rpc("nc_marcar_usada", { p_id: id, p_reclamo: null });
    if (error) return toast.error(error.message);
    toast.success("Nota de crédito marcada como usada");
    setR(x => x + 1);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <Button onClick={() => setCargar(true)}><Camera className="w-4 h-4 mr-1" />Cargar nota de crédito</Button>
        <Select value={filtro} onValueChange={setFiltro}>
          <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="autorizada">Disponibles (sin usar)</SelectItem>
            <SelectItem value="usada">Usadas</SelectItem>
            <SelectItem value="todas">Todas</SelectItem>
          </SelectContent>
        </Select>
        {sesion.modo === "local" && (
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={soloLocal} onCheckedChange={setSoloLocal} /> Solo este local
          </label>
        )}
      </div>
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
        <Input className="pl-9" placeholder="Buscar por N° (NC-0001), nombre o teléfono" value={texto} onChange={e => setTexto(e.target.value)} />
      </div>

      {cargando && <p className="text-muted-foreground text-sm">Cargando...</p>}
      {!cargando && lista.length === 0 && <p className="text-muted-foreground text-sm py-6 text-center">No hay notas de crédito con este filtro.</p>}
      {lista.map(nc => (
        <Card key={nc.id}>
          <CardContent className="p-3 space-y-2">
            <NcFila nc={nc} />
            {nc.estado === "usada" && <div className="text-xs">Usada el {fecha(nc.usada_at)}{nc.usada_por ? ` por ${nc.usada_por}` : ""}</div>}
            {nc.nro_sistema && <div className="text-xs">N° en el sistema: {nc.nro_sistema}</div>}
            <div className="flex flex-wrap gap-2">
              {nc.foto && <Button size="sm" variant="outline" onClick={() => verFoto(nc.foto)}>Ver foto</Button>}
              {puedeGestionar && nc.estado !== "usada" && <Button size="sm" variant="outline" onClick={() => marcarUsada(nc.id)}>Marcar como usada</Button>}
            </div>
          </CardContent>
        </Card>
      ))}

      {cargar && <CargarNC onClose={() => setCargar(false)} onCargada={() => { setCargar(false); setFiltro("todas"); setR(x => x + 1); }} />}
    </div>
  );
}

// ------------------------------------------------------------------
// Mails de clientes (solo administradores)
// ------------------------------------------------------------------
const CASILLA = "myphoneservicetecnico@gmail.com";

function MailsClientes() {
  const [filtro, setFiltro] = useState("nuevo");
  const [lista, setLista] = useState<any[]>([]);
  const [abierto, setAbierto] = useState<number | null>(null);
  const [notas, setNotas] = useState<Record<number, string>>({});
  const [r, setR] = useState(0);
  useEffect(() => {
    let q = db.from("mails_clientes").select("*").order("recibido_at", { ascending: false }).limit(200);
    if (filtro !== "todos") q = q.eq("estado", filtro);
    q.then(({ data, error }: any) => { if (error) toast.error(error.message); setLista(data || []); });
  }, [filtro, r]);
  const cambiar = async (m: any, estado: string) => {
    if (estado === "respondido" && !(notas[m.id] || "").trim()) return toast.error("Escribí qué se le respondió");
    const { error } = await db.rpc("mails_actualizar", { p_id: m.id, p_estado: estado, p_nota: notas[m.id] || "" });
    if (error) return toast.error(error.message);
    toast.success(estado === "respondido" ? "Marcado como respondido" : estado === "archivado" ? "Archivado" : "Volvió a Nuevos");
    setR(x => x + 1);
  };
  const responder = (m: any) => {
    const asunto = m.asunto?.toLowerCase().startsWith("re:") ? m.asunto : `Re: ${m.asunto || ""}`;
    window.open(`https://mail.google.com/mail/?authuser=${encodeURIComponent(CASILLA)}&view=cm&fs=1&to=${encodeURIComponent(m.remitente_email || "")}&su=${encodeURIComponent(asunto)}`,
      "_blank", "noopener,noreferrer");
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {[["nuevo", "Nuevos"], ["respondido", "Respondidos"], ["archivado", "Archivados"], ["todos", "Todos"]].map(([v, l]) => (
          <Button key={v} size="sm" variant={filtro === v ? "default" : "outline"} onClick={() => setFiltro(v)}>{l}</Button>
        ))}
        <Button size="icon" variant="outline" className="ml-auto" onClick={() => setR(x => x + 1)}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      <p className="text-xs text-muted-foreground">Llegan solos desde {CASILLA} (bandeja Principal), cada 5 minutos. Se responde desde Gmail.</p>
      {lista.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">No hay mails acá.</p>}
      {lista.map(m => (
        <Card key={m.id}>
          <CardContent className="p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{m.remitente || m.remitente_email}</span>
              <span className="text-xs text-muted-foreground">{m.remitente_email} · {fecha(m.recibido_at)}</span>
              {m.estado === "nuevo" && <Badge className="bg-warning text-warning-foreground">Nuevo</Badge>}
              {m.estado === "respondido" && <Badge className="bg-success text-success-foreground">Respondido</Badge>}
              {m.estado === "archivado" && <Badge variant="outline">Archivado</Badge>}
              {m.tiene_adjuntos && <Badge variant="outline">Tiene adjuntos: ver en Gmail</Badge>}
            </div>
            <div className="font-medium">{m.asunto || "(sin asunto)"}</div>
            <div className={`text-sm whitespace-pre-wrap ${abierto === m.id ? "" : "line-clamp-3"}`}>{m.cuerpo}</div>
            {(m.cuerpo || "").length > 200 && (
              <button className="text-xs underline" onClick={() => setAbierto(abierto === m.id ? null : m.id)}>{abierto === m.id ? "Ver menos" : "Ver todo"}</button>
            )}
            {m.estado !== "nuevo" && (
              <div className="text-xs text-muted-foreground">{m.nota ? `${m.nota} · ` : ""}{m.atendido_por} · {fecha(m.atendido_at)}</div>
            )}
            {m.estado === "nuevo" ? (
              <div className="space-y-2">
                <Input placeholder="Qué se le respondió (para marcarlo como respondido)" value={notas[m.id] || ""}
                  onChange={e => setNotas(n => ({ ...n, [m.id]: e.target.value }))} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => responder(m)}><Send className="w-4 h-4 mr-1" />Responder en Gmail</Button>
                  <Button size="sm" onClick={() => cambiar(m, "respondido")}>Marcar respondido</Button>
                  <Button size="sm" variant="ghost" onClick={() => cambiar(m, "archivado")}>Archivar</Button>
                </div>
              </div>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => cambiar(m, "nuevo")}>Volver a Nuevos</Button>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function F({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return <div className={`space-y-1.5 ${full ? "sm:col-span-2" : ""}`}><Label>{label}</Label>{children}</div>;
}
function Si({ label, v, on, full }: { label: string; v: boolean; on: (v: boolean) => void; full?: boolean }) {
  return (
    <label className={`flex items-center justify-between gap-3 rounded-md border p-3 cursor-pointer ${full ? "sm:col-span-2" : ""}`}>
      <span className="text-sm">{label}</span>
      <Switch checked={v} onCheckedChange={on} />
    </label>
  );
}
// Pregunta de sí o no con dos botones (arranca sin responder)
function SiNoPregunta({ label, v, on }: { label: string; v: boolean | null; on: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border p-3">
      <span className="text-sm">{label} *</span>
      <div className="flex gap-1">
        <Button type="button" size="sm" variant={v === true ? "default" : "outline"} onClick={() => on(true)}>Sí</Button>
        <Button type="button" size="sm" variant={v === false ? "default" : "outline"} onClick={() => on(false)}>No</Button>
      </div>
    </div>
  );
}
function Seccion({ titulo }: { titulo: string }) {
  return <h3 className="sm:col-span-2 font-semibold border-b pb-1 mt-2">{titulo}</h3>;
}
function Dato({ l, v }: { l: string; v: string }) {
  return <div><span className="text-muted-foreground">{l}:</span> {v}</div>;
}
function Stat({ n, l, cls }: { n: number; l: string; cls: string }) {
  return (
    <Card><CardContent className="p-3"><div className={`text-2xl font-bold ${cls}`}>{n}</div><div className="text-xs text-muted-foreground">{l}</div></CardContent></Card>
  );
}
