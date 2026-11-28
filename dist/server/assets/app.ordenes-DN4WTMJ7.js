import { jsx, jsxs, Fragment } from "react/jsx-runtime";
import * as React from "react";
import { useState, useEffect } from "react";
import { s as supabase } from "./client-CzxaLLtB.js";
import { u as useAuth } from "./use-auth-DLEZ3udt.js";
import { C as Card, d as CardContent, a as CardHeader, b as CardTitle } from "./card-DQ5v2DYb.js";
import { I as Input } from "./input-C0QjszdI.js";
import { L as Label } from "./label-JU3yqRBo.js";
import { B as Button } from "./button-BC9oXVxV.js";
import { T as Textarea, S as Switch, D as Dialog, a as DialogContent, b as DialogHeader, c as DialogTitle } from "./dialog-BXbF97Xx.js";
import { B as Badge } from "./badge-DyfXZgLs.js";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check, RefreshCw, CheckCircle2, Printer, Search, KeyRound, Camera, X, MessageCircle } from "lucide-react";
import { c as cn } from "./utils-H80jjgLf.js";
import { T as Tabs, a as TabsList, b as TabsTrigger, c as TabsContent } from "./tabs-D_u1EXWn.js";
import { S as Select, a as SelectTrigger, b as SelectValue, c as SelectContent, d as SelectItem } from "./select-CZRUt5a6.js";
import { toast } from "sonner";
import { a as abrirWhatsApp } from "./whatsapp-BqAIAvJ7.js";
import "@supabase/supabase-js";
import "@radix-ui/react-label";
import "class-variance-authority";
import "@radix-ui/react-slot";
import "@radix-ui/react-switch";
import "@radix-ui/react-dialog";
import "clsx";
import "tailwind-merge";
import "@radix-ui/react-tabs";
import "@radix-ui/react-select";
import "./calculos-LqmsU6ks.js";
const Checkbox = React.forwardRef(({ className, ...props }, ref) => /* @__PURE__ */ jsx(
  CheckboxPrimitive.Root,
  {
    ref,
    className: cn(
      "grid place-content-center peer h-4 w-4 shrink-0 rounded-sm border border-primary shadow cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground",
      className
    ),
    ...props,
    children: /* @__PURE__ */ jsx(CheckboxPrimitive.Indicator, { className: cn("grid place-content-center text-current"), children: /* @__PURE__ */ jsx(Check, { className: "h-4 w-4" }) })
  }
));
Checkbox.displayName = CheckboxPrimitive.Root.displayName;
const db = supabase;
const TIPOS_EQUIPO = ["Celular", "Tablet", "Notebook", "Reloj", "Consola", "Otro"];
const CALIDADES = ["Original", "OLED", "No lleva repuesto"];
const FORMAS_PAGO = ["Efectivo", "Débito", "Crédito", "QR / Mercado Pago", "Transferencia", "Nota de crédito"];
const CHECK_INGRESO = [["no_enciende", "No enciende"], ["pantalla_rota", "Pantalla rota o marcada"], ["tapa_rota", "Tapa trasera rota"], ["golpes", "Golpes"], ["rayas", "Rayas"], ["humedad", "Signos de humedad"], ["bateria_hinchada", "Batería hinchada"], ["sin_bandeja", "Sin bandeja SIM"], ["deja_chip", "Deja el chip"], ["deja_sd", "Deja tarjeta SD"]];
const FUNCIONES = [["enciende", "Enciende"], ["pantalla", "Pantalla y táctil"], ["carga", "Carga"], ["camaras", "Cámaras"], ["audio", "Audio / parlante"], ["microfono", "Micrófono"], ["senal", "Señal / WiFi"], ["botones", "Botones"], ["biometria", "Huella / Face ID"]];
const TECNICO_ESTADOS = [["ingresado", "Ingresado"], ["en_diagnostico", "En diagnóstico"], ["esperando_confirmacion", "Esperando confirmación"], ["esperando_repuesto", "Esperando repuesto"], ["en_reparacion", "En reparación"], ["terminado", "Terminado"], ["sin_solucion", "Sin solución"]];
const tecTexto = (e) => TECNICO_ESTADOS.find(([v]) => v === e)?.[1] ?? "";
const tecTermino = (e) => e === "terminado" || e === "sin_solucion";
const REPUESTO_UI = {
  a_pedir: {
    l: "Repuesto a pedir",
    c: "bg-destructive text-destructive-foreground"
  },
  pedido: {
    l: "Repuesto pedido",
    c: "bg-warning text-warning-foreground"
  },
  llego: {
    l: "Repuesto llegó",
    c: "bg-success text-success-foreground"
  }
};
const NOTA_LEGAL = ["Si el equipo no fuera retirado dentro de los 30 días de la fecha de recepción del mismo, será considerado abandonado en los términos de los Art. 2525 y art. 2526 de CC, quedando facultados a darle el destino que consideremos pertinente.", "El comprobante de recepción es al portador y contra su presentación se entregará el equipo.", "EL PRESUPUESTO QUEDA SUJETO A LA VARIACIÓN DEL DÓLAR. SI SOLO ABONA UNA SEÑA, EL SALDO RESTANTE QUEDARÁ SUJETO AL AUMENTO DEL VALOR DEL REPUESTO.", "#MyPhone no se responsabiliza por la pérdida de soft o datos personales en el equipo, como así tampoco de la pérdida de CHIP Y MICRO SD, se recomienda retirarlos y hacer backup."];
const fecha = (iso) => iso ? new Date(iso).toLocaleString("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  hour12: false
}) : "—";
const fechaCorta = (iso) => iso ? new Date(iso).toLocaleDateString("es-AR") : "—";
const plata = (n) => n == null || n === "" ? "—" : "$" + Number(n).toLocaleString("es-AR", {
  maximumFractionDigits: 2
});
const aNumero = (t) => {
  const n = Number(String(t).replace(/\$/g, "").replace(/\./g, "").replace(",", ".").trim());
  return Number.isFinite(n) && String(t).trim() !== "" ? n : null;
};
const limpiar = (t) => t.replace(/[,()%*]/g, " ").trim();
const equipoDe = (o) => [o.equipo_marca, o.equipo_modelo].filter(Boolean).join(" ");
const checklistTexto = (c) => CHECK_INGRESO.filter(([k]) => c?.[k]).map(([, l]) => l).join(", ");
const telWhatsApp = (tel) => {
  let t = (tel || "").replace(/\D/g, "");
  if (t.startsWith("0")) t = t.slice(1);
  if (t.length === 10) t = "549" + t;
  return t;
};
async function comprimirImagen(file) {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bmp = await createImageBitmap(file);
    const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * escala);
    canvas.height = Math.round(bmp.height * escala);
    canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return await new Promise((res) => canvas.toBlob((b) => res(b || file), "image/jpeg", 0.8));
  } catch {
    return file;
  }
}
async function subirFotos(files, carpeta) {
  const rutas = [];
  for (let i = 0; i < files.length; i++) {
    const blob = await comprimirImagen(files[i]);
    const ruta = `ordenes/${carpeta}/${Date.now()}-${i}.jpg`;
    const {
      error
    } = await supabase.storage.from("reclamos").upload(ruta, blob, {
      contentType: "image/jpeg"
    });
    if (error) throw new Error(`No se pudo subir la foto ${i + 1}: ${error.message}`);
    rutas.push(ruta);
  }
  return rutas;
}
let localesCache = null;
function cargarLocales() {
  if (!localesCache) {
    localesCache = db.rpc("reclamos_sucursales").then(({
      data,
      error
    }) => {
      if (error) {
        localesCache = null;
        return [];
      }
      return (data || []).map((x) => ({
        id: String(x.id),
        nombre: x.nombre
      }));
    });
  }
  return localesCache;
}
const nombreLocal = (locales, id) => locales.find((l) => l.id === String(id))?.nombre || "-";
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;"
})[c]);
function htmlTicket(o, local, imprimir = true) {
  const fila = (l, v) => v == null || v === "" ? "" : `<div class="f"><b>${esc(l)}:</b> ${esc(v)}</div>`;
  const ingreso = [checklistTexto(o.ingreso_checklist), o.ingreso_estado].filter(Boolean).join(". ");
  const saldo = o.presupuesto != null ? Number(o.presupuesto) - Number(o.sena || 0) : null;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Orden ${esc(o.numero)}</title>
<style>
  @page { size: 58mm auto; margin: 0; }
  * { box-sizing: border-box; }
  body { width: 48mm; margin: 2mm auto; font-family: Arial, Helvetica, sans-serif; font-size: 11px; line-height: 1.25; color: #000; }
  h1 { font-size: 20px; text-align: center; margin: 0; }
  .c { text-align: center; }
  .n { font-size: 17px; font-weight: bold; text-align: center; margin: 3px 0; }
  .t { font-weight: bold; text-transform: uppercase; font-size: 10px; margin-top: 5px; border-bottom: 1px solid #000; }
  .f { margin: 1px 0; word-wrap: break-word; }
  .sep { border-top: 1px dashed #000; margin: 6px 0; }
  .firma { margin-top: 26px; border-top: 1px solid #000; text-align: center; font-size: 9px; }
  .legal { font-size: 8.5px; text-align: justify; margin: 3px 0; }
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
  ${NOTA_LEGAL.map((p) => `<p class="legal">${esc(p)}</p>`).join("")}
  <div class="c" style="font-size:9px"><b>WhatsApp: 2996 724624</b><br><b>myphoneav.argentina@gmail.com</b></div>

  <div class="sep"></div>
  <div class="t">Retiro del equipo</div>
  <div class="firma">Firma</div>
  <div class="firma">Aclaración y DNI</div>
  <div class="firma">Fecha</div>
  <div style="height:8mm"></div>
${imprimir ? `<script>window.onload = function () { window.print(); setTimeout(function () { window.close(); }, 500); };<\/script>` : ""}
</body></html>`;
  return html;
}
function imprimirTicket(o, local) {
  const html = htmlTicket(o, local);
  const w = window.open("", "_blank", "width=420,height=700");
  if (!w) return toast.error("El navegador bloqueó la ventana del ticket: permití las ventanas emergentes para este sitio");
  w.document.open();
  w.document.write(html);
  w.document.close();
}
const CLAVE_VENDEDOR = "pendientes_vendedor";
const leerVendedor = () => {
  try {
    return localStorage.getItem(CLAVE_VENDEDOR) || "";
  } catch {
    return "";
  }
};
const guardarVendedor = (v) => {
  try {
    localStorage.setItem(CLAVE_VENDEDOR, v);
  } catch {
  }
};
function OrdenesPage() {
  const {
    user,
    isAdmin,
    nombre,
    sucursalId
  } = useAuth();
  const [rol, setRol] = useState(null);
  const [vendedor, setVendedor] = useState("");
  const [tab, setTab] = useState("nueva");
  const [recarga, setRecarga] = useState(0);
  useEffect(() => {
    if (!user) return;
    db.rpc("reclamos_rol").then(({
      data
    }) => setRol(data || ""));
  }, [user?.id]);
  useEffect(() => {
    setVendedor(leerVendedor());
  }, []);
  if (rol === null) return /* @__PURE__ */ jsx("p", { className: "text-muted-foreground", children: "Cargando..." });
  const gestor = isAdmin || rol === "administrador" || rol === "encargado";
  if (rol === "tecnico") return /* @__PURE__ */ jsx(PantallaTecnico, {});
  if (!gestor && !sucursalId) return /* @__PURE__ */ jsx("p", { className: "text-destructive py-8 text-center", children: "Este usuario no tiene un local asignado." });
  const ses = gestor ? {
    gestor,
    nombre: nombre || "Encargado"
  } : {
    gestor,
    sucursalId: String(sucursalId),
    nombre: vendedor || nombre || "Vendedor"
  };
  const recargar = () => setRecarga((r) => r + 1);
  return /* @__PURE__ */ jsxs("div", { className: "space-y-4", children: [
    /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap items-end justify-between gap-2", children: [
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("h1", { className: "text-2xl font-bold", children: "Órdenes de reparación" }),
        /* @__PURE__ */ jsx("p", { className: "text-sm text-muted-foreground", children: gestor ? "Todos los locales" : nombre })
      ] }),
      !gestor && /* @__PURE__ */ jsxs("div", { className: "w-48 space-y-1", children: [
        /* @__PURE__ */ jsx(Label, { className: "text-xs", children: "Vendedor de turno" }),
        /* @__PURE__ */ jsx(Input, { value: vendedor, placeholder: "Tu nombre", onChange: (e) => {
          setVendedor(e.target.value);
          guardarVendedor(e.target.value);
        } })
      ] })
    ] }),
    /* @__PURE__ */ jsxs(Tabs, { value: tab, onValueChange: setTab, children: [
      /* @__PURE__ */ jsxs(TabsList, { className: `grid w-full ${gestor ? "grid-cols-5" : "grid-cols-4"} h-auto`, children: [
        /* @__PURE__ */ jsx(TabsTrigger, { value: "nueva", children: "Nueva" }),
        /* @__PURE__ */ jsx(TabsTrigger, { value: "en_taller", children: "En taller" }),
        /* @__PURE__ */ jsx(TabsTrigger, { value: "terminada", children: "Terminadas" }),
        /* @__PURE__ */ jsx(TabsTrigger, { value: "entregada", children: "Entregadas" }),
        gestor && /* @__PURE__ */ jsx(TabsTrigger, { value: "repuestos", children: "Repuestos" })
      ] }),
      /* @__PURE__ */ jsx(TabsContent, { value: "nueva", children: /* @__PURE__ */ jsx(NuevaOrden, { ses, onCreada: recargar }) }),
      ["en_taller", "terminada", "entregada"].map((e) => /* @__PURE__ */ jsx(TabsContent, { value: e, children: /* @__PURE__ */ jsx(ListaOrdenes, { ses, estado: e, recarga, onCambio: recargar }) }, e)),
      gestor && /* @__PURE__ */ jsx(TabsContent, { value: "repuestos", children: /* @__PURE__ */ jsx(Repuestos, { ses, recarga, onCambio: recargar }) })
    ] })
  ] });
}
function F({
  label,
  children,
  full
}) {
  return /* @__PURE__ */ jsxs("div", { className: `space-y-1 ${full ? "sm:col-span-2" : ""}`, children: [
    /* @__PURE__ */ jsx(Label, { children: label }),
    children
  ] });
}
function Seccion({
  titulo
}) {
  return /* @__PURE__ */ jsx("h3", { className: "sm:col-span-2 font-semibold border-b pb-1 mt-2", children: titulo });
}
function Elegir({
  v,
  on,
  opciones,
  placeholder = "Elegí"
}) {
  return /* @__PURE__ */ jsxs(Select, { value: v, onValueChange: on, children: [
    /* @__PURE__ */ jsx(SelectTrigger, { children: /* @__PURE__ */ jsx(SelectValue, { placeholder }) }),
    /* @__PURE__ */ jsx(SelectContent, { children: opciones.map((o) => /* @__PURE__ */ jsx(SelectItem, { value: o, children: o }, o)) })
  ] });
}
function Fotos({
  fotos,
  setFotos,
  texto
}) {
  return /* @__PURE__ */ jsxs("div", { className: "sm:col-span-2 space-y-2", children: [
    /* @__PURE__ */ jsxs("label", { className: "flex items-center justify-center gap-2 border-2 border-dashed rounded-lg p-4 cursor-pointer hover:bg-muted text-sm", children: [
      /* @__PURE__ */ jsx(Camera, { className: "w-5 h-5" }),
      " ",
      texto,
      /* @__PURE__ */ jsx("input", { type: "file", accept: "image/*", multiple: true, className: "hidden", onChange: (e) => {
        setFotos([...fotos, ...Array.from(e.target.files || [])]);
        e.target.value = "";
      } })
    ] }),
    fotos.length > 0 && /* @__PURE__ */ jsx("div", { className: "flex flex-wrap gap-2", children: fotos.map((f, i) => /* @__PURE__ */ jsxs("div", { className: "relative", children: [
      /* @__PURE__ */ jsx("img", { src: URL.createObjectURL(f), alt: "", className: "w-20 h-20 object-cover rounded-md border" }),
      /* @__PURE__ */ jsx("button", { type: "button", onClick: () => setFotos(fotos.filter((_, j) => j !== i)), className: "absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-0.5", children: /* @__PURE__ */ jsx(X, { className: "w-3 h-3" }) })
    ] }, i)) })
  ] });
}
function Patron({
  valor,
  onCambio
}) {
  const seq = valor ? valor.split("-").map(Number) : [];
  const tocar = (n) => {
    if (!seq.includes(n)) onCambio([...seq, n].join("-"));
  };
  return /* @__PURE__ */ jsxs("div", { className: "space-y-2", children: [
    /* @__PURE__ */ jsx("div", { className: "grid grid-cols-3 gap-3 w-36", children: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
      const orden = seq.indexOf(n);
      return /* @__PURE__ */ jsx("button", { type: "button", onClick: () => tocar(n), className: `w-10 h-10 rounded-full border-2 text-sm font-bold ${orden >= 0 ? "bg-primary text-primary-foreground border-primary" : "border-muted-foreground/40"}`, children: orden >= 0 ? orden + 1 : "" }, n);
    }) }),
    /* @__PURE__ */ jsxs("div", { className: "flex items-center gap-2 text-sm", children: [
      /* @__PURE__ */ jsx("span", { children: seq.length ? `Orden: ${seq.join(" → ")}` : "Tocá los puntos en el orden del patrón" }),
      seq.length > 0 && /* @__PURE__ */ jsx(Button, { type: "button", size: "sm", variant: "ghost", onClick: () => onCambio(""), children: "Borrar" })
    ] })
  ] });
}
function CargarClave({
  ordenId,
  onListo
}) {
  const [pin, setPin] = useState("");
  const [patron, setPatron] = useState("");
  const [g, setG] = useState(false);
  const guardar = async () => {
    if (!pin.trim() && !patron) return toast.error("Cargá un PIN o un patrón");
    setG(true);
    const {
      error
    } = await db.rpc("orden_guardar_clave", {
      p_orden: ordenId,
      p_pin: pin,
      p_patron: patron
    });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success("Clave guardada (solo la ven el técnico y los encargados)");
    onListo();
  };
  return /* @__PURE__ */ jsxs("div", { className: "space-y-3", children: [
    /* @__PURE__ */ jsx(F, { label: "PIN o contraseña", children: /* @__PURE__ */ jsx(Input, { value: pin, onChange: (e) => setPin(e.target.value), placeholder: "Ej: 1234" }) }),
    /* @__PURE__ */ jsx(F, { label: "Patrón", children: /* @__PURE__ */ jsx(Patron, { valor: patron, onCambio: setPatron }) }),
    /* @__PURE__ */ jsx(Button, { onClick: guardar, disabled: g, children: "Guardar clave" })
  ] });
}
const VACIO = {
  sucursal_id: "",
  vendedor: "",
  cliente_nombre: "",
  cliente_telefono: "",
  cliente_direccion: "",
  equipo_tipo: "Celular",
  equipo_marca: "",
  equipo_modelo: "",
  equipo_serie: "",
  falla: "",
  ingreso_estado: "",
  accesorios: "",
  tipo_ingreso: "diagnostico",
  presupuesto: "",
  repuesto_desc: "",
  calidad: "",
  sena: "",
  sena_forma_pago: ""
};
function NuevaOrden({
  ses,
  onCreada
}) {
  const {
    user
  } = useAuth();
  const [f, setF] = useState({
    ...VACIO,
    sucursal_id: ses.sucursalId || "",
    vendedor: ses.gestor ? ses.nombre : leerVendedor()
  });
  const [check, setCheck] = useState({});
  const [fotos, setFotos] = useState([]);
  const [pin, setPin] = useState("");
  const [patron, setPatron] = useState("");
  const [locales, setLocales] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [g, setG] = useState(false);
  const [creada, setCreada] = useState(null);
  useEffect(() => {
    cargarLocales().then(setLocales);
  }, []);
  const set = (k, v) => setF((x) => ({
    ...x,
    [k]: v
  }));
  const esRep = f.tipo_ingreso === "reparacion";
  const buscarCliente = async (t) => {
    const q = limpiar(t);
    if (q.length < 3) return setClientes([]);
    const {
      data
    } = await db.from("ordenes").select("cliente_nombre, cliente_telefono, cliente_direccion").or(`cliente_telefono.ilike.%${q}%,cliente_nombre.ilike.%${q}%`).order("created_at", {
      ascending: false
    }).limit(20);
    const vistos = /* @__PURE__ */ new Set();
    setClientes((data || []).filter((c) => {
      const k = c.cliente_telefono;
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    }).slice(0, 5));
  };
  const guardar = async () => {
    const falta = [];
    const vacio = (v) => !v || !v.trim();
    if (!f.sucursal_id) falta.push("local");
    if (vacio(f.vendedor)) falta.push("vendedor");
    if (vacio(f.cliente_nombre)) falta.push("nombre del cliente");
    if (f.cliente_telefono.replace(/\D/g, "").length < 8) falta.push("teléfono");
    if (vacio(f.equipo_marca)) falta.push("marca");
    if (vacio(f.equipo_modelo)) falta.push("modelo");
    if (vacio(f.falla)) falta.push("falla");
    if (fotos.length === 0) falta.push("al menos una foto de ingreso");
    if (esRep) {
      if (aNumero(f.presupuesto) == null) falta.push("presupuesto");
      if (vacio(f.repuesto_desc)) falta.push("qué se va a hacer / repuesto");
      if (!f.calidad) falta.push("calidad del repuesto");
      if (aNumero(f.sena) && !f.sena_forma_pago) falta.push("forma de pago de la seña");
    }
    if (falta.length) return toast.error(`Falta completar: ${falta.join(", ")}`);
    setG(true);
    try {
      const rutas = await subirFotos(fotos, f.sucursal_id);
      const datos = {
        ...f,
        sucursal_id: Number(f.sucursal_id),
        vendedor: f.vendedor.trim(),
        user_id: user?.id,
        ingreso_checklist: check,
        fotos_ingreso: rutas,
        presupuesto: esRep ? aNumero(f.presupuesto) : null,
        repuesto_desc: esRep ? f.repuesto_desc.trim() : null,
        calidad: esRep ? f.calidad : null,
        sena: esRep ? aNumero(f.sena) : null,
        sena_forma_pago: esRep && aNumero(f.sena) ? f.sena_forma_pago : null
      };
      Object.keys(datos).forEach((k) => {
        if (datos[k] === "") datos[k] = null;
      });
      const {
        data,
        error
      } = await db.from("ordenes").insert(datos).select("*").single();
      if (error) throw new Error(error.message);
      if (pin.trim() || patron) {
        const r = await db.rpc("orden_guardar_clave", {
          p_orden: data.id,
          p_pin: pin,
          p_patron: patron
        });
        if (r.error) toast.error(`La orden se guardó, pero no la clave: ${r.error.message}`);
      }
      if (!ses.gestor) guardarVendedor(f.vendedor.trim());
      setCreada(data);
      onCreada();
    } catch (e) {
      toast.error(e.message || "No se pudo guardar la orden");
    } finally {
      setG(false);
    }
  };
  const otra = () => {
    setCreada(null);
    setFotos([]);
    setCheck({});
    setPin("");
    setPatron("");
    setClientes([]);
    setF({
      ...VACIO,
      sucursal_id: f.sucursal_id,
      vendedor: f.vendedor
    });
  };
  if (creada) {
    const local = nombreLocal(locales, creada.sucursal_id);
    return /* @__PURE__ */ jsx(Card, { className: "border-2 border-success", children: /* @__PURE__ */ jsxs(CardContent, { className: "p-6 space-y-4", children: [
      /* @__PURE__ */ jsxs("p", { className: "text-2xl font-bold flex items-center gap-2", children: [
        /* @__PURE__ */ jsx(CheckCircle2, { className: "w-6 h-6 text-success" }),
        "Orden ",
        creada.numero
      ] }),
      /* @__PURE__ */ jsxs("p", { children: [
        creada.cliente_nombre,
        " · ",
        equipoDe(creada)
      ] }),
      creada.repuesto_estado === "a_pedir" && /* @__PURE__ */ jsx(Badge, { className: REPUESTO_UI.a_pedir.c, children: "Pasó a Repuestos a pedir" }),
      /* @__PURE__ */ jsx("p", { className: "text-sm", children: "Imprimí el ticket, hacé firmar al cliente y dale su copia." }),
      /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap gap-2", children: [
        /* @__PURE__ */ jsxs(Button, { size: "lg", onClick: () => imprimirTicket(creada, local), children: [
          /* @__PURE__ */ jsx(Printer, { className: "w-4 h-4 mr-1" }),
          "Imprimir ticket"
        ] }),
        /* @__PURE__ */ jsx(Button, { variant: "outline", onClick: otra, children: "Cargar otra orden" })
      ] })
    ] }) });
  }
  return /* @__PURE__ */ jsxs(Card, { children: [
    /* @__PURE__ */ jsx(CardHeader, { children: /* @__PURE__ */ jsx(CardTitle, { children: "Nueva orden" }) }),
    /* @__PURE__ */ jsxs(CardContent, { className: "grid grid-cols-1 sm:grid-cols-2 gap-4", children: [
      ses.gestor && /* @__PURE__ */ jsx(F, { label: "Local *", children: /* @__PURE__ */ jsxs(Select, { value: f.sucursal_id, onValueChange: (v) => set("sucursal_id", v), children: [
        /* @__PURE__ */ jsx(SelectTrigger, { children: /* @__PURE__ */ jsx(SelectValue, { placeholder: "Elegí el local" }) }),
        /* @__PURE__ */ jsx(SelectContent, { children: locales.map((l) => /* @__PURE__ */ jsx(SelectItem, { value: l.id, children: l.nombre }, l.id)) })
      ] }) }),
      /* @__PURE__ */ jsx(F, { label: "Vendedor *", children: /* @__PURE__ */ jsx(Input, { value: f.vendedor, onChange: (e) => set("vendedor", e.target.value) }) }),
      /* @__PURE__ */ jsx(Seccion, { titulo: "Cliente" }),
      /* @__PURE__ */ jsx(F, { label: "Teléfono *", children: /* @__PURE__ */ jsx(Input, { inputMode: "tel", placeholder: "299 4 123456", value: f.cliente_telefono, onChange: (e) => {
        set("cliente_telefono", e.target.value);
        buscarCliente(e.target.value);
      } }) }),
      /* @__PURE__ */ jsx(F, { label: "Nombre y apellido *", children: /* @__PURE__ */ jsx(Input, { value: f.cliente_nombre, onChange: (e) => {
        set("cliente_nombre", e.target.value);
        buscarCliente(e.target.value);
      } }) }),
      clientes.length > 0 && /* @__PURE__ */ jsxs("div", { className: "sm:col-span-2 space-y-1", children: [
        /* @__PURE__ */ jsx("p", { className: "text-xs text-muted-foreground", children: "Clientes de órdenes anteriores (tocá para completar):" }),
        /* @__PURE__ */ jsx("div", { className: "flex flex-wrap gap-2", children: clientes.map((c) => /* @__PURE__ */ jsxs(Button, { type: "button", size: "sm", variant: "outline", onClick: () => {
          setF((x) => ({
            ...x,
            cliente_nombre: c.cliente_nombre,
            cliente_telefono: c.cliente_telefono,
            cliente_direccion: c.cliente_direccion || ""
          }));
          setClientes([]);
        }, children: [
          c.cliente_nombre,
          " · ",
          c.cliente_telefono
        ] }, c.cliente_telefono)) })
      ] }),
      /* @__PURE__ */ jsx(F, { label: "Dirección", full: true, children: /* @__PURE__ */ jsx(Input, { value: f.cliente_direccion, onChange: (e) => set("cliente_direccion", e.target.value) }) }),
      /* @__PURE__ */ jsx(Seccion, { titulo: "Equipo" }),
      /* @__PURE__ */ jsx(F, { label: "Tipo *", children: /* @__PURE__ */ jsx(Elegir, { v: f.equipo_tipo, on: (v) => set("equipo_tipo", v), opciones: TIPOS_EQUIPO }) }),
      /* @__PURE__ */ jsx(F, { label: "N° de serie", children: /* @__PURE__ */ jsx(Input, { value: f.equipo_serie, onChange: (e) => set("equipo_serie", e.target.value) }) }),
      /* @__PURE__ */ jsx(F, { label: "Marca *", children: /* @__PURE__ */ jsx(Input, { placeholder: "Ej: Samsung", value: f.equipo_marca, onChange: (e) => set("equipo_marca", e.target.value) }) }),
      /* @__PURE__ */ jsx(F, { label: "Modelo *", children: /* @__PURE__ */ jsx(Input, { placeholder: "Ej: A22", value: f.equipo_modelo, onChange: (e) => set("equipo_modelo", e.target.value) }) }),
      /* @__PURE__ */ jsx(F, { label: "Falla (lo que cuenta el cliente) *", full: true, children: /* @__PURE__ */ jsx(Textarea, { rows: 2, value: f.falla, onChange: (e) => set("falla", e.target.value) }) }),
      /* @__PURE__ */ jsx(Seccion, { titulo: "Cómo ingresa" }),
      /* @__PURE__ */ jsx("div", { className: "sm:col-span-2 grid grid-cols-2 gap-2", children: CHECK_INGRESO.map(([k, l]) => /* @__PURE__ */ jsxs("label", { className: "flex items-center gap-2 text-sm rounded-md border p-2", children: [
        /* @__PURE__ */ jsx(Checkbox, { checked: !!check[k], onCheckedChange: (v) => setCheck((c) => ({
          ...c,
          [k]: !!v
        })) }),
        l
      ] }, k)) }),
      /* @__PURE__ */ jsx(F, { label: "Otros detalles de cómo ingresa", full: true, children: /* @__PURE__ */ jsx(Textarea, { rows: 2, placeholder: "Ej: rayón en la esquina superior, falta un tornillo", value: f.ingreso_estado, onChange: (e) => set("ingreso_estado", e.target.value) }) }),
      /* @__PURE__ */ jsx(F, { label: "Accesorios que deja", full: true, children: /* @__PURE__ */ jsx(Input, { placeholder: "Ej: funda y cargador", value: f.accesorios, onChange: (e) => set("accesorios", e.target.value) }) }),
      /* @__PURE__ */ jsxs("div", { className: "sm:col-span-2 space-y-1", children: [
        /* @__PURE__ */ jsx(Label, { children: "Fotos de ingreso *" }),
        /* @__PURE__ */ jsx("p", { className: "text-sm text-muted-foreground", children: "Frente, dorso y bordes, y cualquier marca." })
      ] }),
      /* @__PURE__ */ jsx(Fotos, { fotos, setFotos, texto: "Sacar o elegir fotos" }),
      /* @__PURE__ */ jsx(Seccion, { titulo: "Diagnóstico o reparación" }),
      /* @__PURE__ */ jsxs("div", { className: "sm:col-span-2 flex gap-2", children: [
        /* @__PURE__ */ jsx(Button, { type: "button", variant: !esRep ? "default" : "outline", onClick: () => set("tipo_ingreso", "diagnostico"), children: "Para diagnóstico" }),
        /* @__PURE__ */ jsx(Button, { type: "button", variant: esRep ? "default" : "outline", onClick: () => set("tipo_ingreso", "reparacion"), children: "Reparación con presupuesto" })
      ] }),
      esRep && /* @__PURE__ */ jsxs(Fragment, { children: [
        /* @__PURE__ */ jsx(F, { label: "Qué se va a hacer / repuesto *", full: true, children: /* @__PURE__ */ jsx(Input, { placeholder: "Ej: cambio de módulo OLED A22", value: f.repuesto_desc, onChange: (e) => set("repuesto_desc", e.target.value) }) }),
        /* @__PURE__ */ jsx(F, { label: "Presupuesto *", children: /* @__PURE__ */ jsx(Input, { inputMode: "decimal", placeholder: "Ej: 85000", value: f.presupuesto, onChange: (e) => set("presupuesto", e.target.value) }) }),
        /* @__PURE__ */ jsx(F, { label: "Calidad del repuesto *", children: /* @__PURE__ */ jsx(Elegir, { v: f.calidad, on: (v) => set("calidad", v), opciones: CALIDADES }) }),
        /* @__PURE__ */ jsx(F, { label: "Seña", children: /* @__PURE__ */ jsx(Input, { inputMode: "decimal", placeholder: "Ej: 42500", value: f.sena, onChange: (e) => set("sena", e.target.value) }) }),
        /* @__PURE__ */ jsx(F, { label: "Forma de pago de la seña", children: /* @__PURE__ */ jsx(Elegir, { v: f.sena_forma_pago, on: (v) => set("sena_forma_pago", v), opciones: FORMAS_PAGO }) }),
        aNumero(f.sena) && f.calidad && f.calidad !== "No lleva repuesto" ? /* @__PURE__ */ jsxs("p", { className: "sm:col-span-2 text-sm rounded-md border border-success bg-success/10 p-3", children: [
          "Con la seña, el repuesto pasa solo a la lista de ",
          /* @__PURE__ */ jsx("b", { children: "Repuestos a pedir" }),
          "."
        ] }) : null
      ] }),
      /* @__PURE__ */ jsx(Seccion, { titulo: "PIN o patrón (opcional)" }),
      /* @__PURE__ */ jsx("p", { className: "sm:col-span-2 text-sm text-muted-foreground", children: "Solo lo ven el técnico y los encargados. No se imprime. Se puede cargar después." }),
      /* @__PURE__ */ jsx(F, { label: "PIN o contraseña", children: /* @__PURE__ */ jsx(Input, { value: pin, onChange: (e) => setPin(e.target.value) }) }),
      /* @__PURE__ */ jsx(F, { label: "Patrón", children: /* @__PURE__ */ jsx(Patron, { valor: patron, onCambio: setPatron }) }),
      /* @__PURE__ */ jsx("div", { className: "sm:col-span-2", children: /* @__PURE__ */ jsx(Button, { onClick: guardar, disabled: g, className: "w-full h-11", size: "lg", children: g ? "Guardando..." : "Guardar orden" }) })
    ] })
  ] });
}
function ListaOrdenes({
  ses,
  estado,
  recarga,
  onCambio
}) {
  const [lista, setLista] = useState([]);
  const [locales, setLocales] = useState([]);
  const [texto, setTexto] = useState("");
  const [todos, setTodos] = useState(ses.gestor);
  const [cargando, setCargando] = useState(false);
  const [abierta, setAbierta] = useState(null);
  const [r, setR] = useState(0);
  useEffect(() => {
    cargarLocales().then(setLocales);
  }, []);
  useEffect(() => {
    setCargando(true);
    let q = db.from("ordenes").select("*").eq("estado", estado).order(estado === "entregada" ? "entregada_at" : "created_at", {
      ascending: estado !== "en_taller" ? false : true
    }).limit(300);
    if (!todos && ses.sucursalId) q = q.eq("sucursal_id", ses.sucursalId);
    const t = limpiar(texto);
    if (t) q = q.or(`numero.ilike.%${t}%,cliente_nombre.ilike.%${t}%,cliente_telefono.ilike.%${t}%,equipo_modelo.ilike.%${t}%,equipo_serie.ilike.%${t}%`);
    q.then(({
      data,
      error
    }) => {
      if (error) toast.error(`No se pudieron leer las órdenes: ${error.message}`);
      setLista(data || []);
      setCargando(false);
    });
  }, [estado, texto, todos, recarga, r]);
  return /* @__PURE__ */ jsxs("div", { className: "space-y-3", children: [
    /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap gap-2 items-center", children: [
      /* @__PURE__ */ jsxs("div", { className: "relative flex-1 min-w-56", children: [
        /* @__PURE__ */ jsx(Search, { className: "w-4 h-4 absolute left-3 top-3 text-muted-foreground" }),
        /* @__PURE__ */ jsx(Input, { className: "pl-9", placeholder: "N° de orden, cliente, teléfono, modelo o serie", value: texto, onChange: (e) => setTexto(e.target.value) })
      ] }),
      !ses.gestor && /* @__PURE__ */ jsxs("label", { className: "flex items-center gap-2 text-sm", children: [
        /* @__PURE__ */ jsx(Switch, { checked: todos, onCheckedChange: setTodos }),
        "Todos los locales"
      ] }),
      /* @__PURE__ */ jsx(Button, { size: "icon", variant: "outline", onClick: () => setR((x) => x + 1), children: /* @__PURE__ */ jsx(RefreshCw, { className: "w-4 h-4" }) })
    ] }),
    cargando && /* @__PURE__ */ jsx("p", { className: "text-sm text-muted-foreground", children: "Cargando..." }),
    !cargando && lista.length === 0 && /* @__PURE__ */ jsx("p", { className: "text-sm text-muted-foreground text-center py-6", children: "No hay órdenes acá." }),
    lista.map((o) => /* @__PURE__ */ jsx(Card, { className: "cursor-pointer hover:bg-muted/50", onClick: () => setAbierta(o), children: /* @__PURE__ */ jsxs(CardContent, { className: "p-3 space-y-1", children: [
      /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [
        /* @__PURE__ */ jsx("span", { className: "font-bold", children: o.numero }),
        /* @__PURE__ */ jsx("span", { className: "text-sm", children: equipoDe(o) }),
        /* @__PURE__ */ jsx(Badge, { variant: "outline", children: o.tipo_ingreso === "reparacion" ? "Reparación" : "Diagnóstico" }),
        o.repuesto_estado && o.estado === "en_taller" && /* @__PURE__ */ jsx(Badge, { className: REPUESTO_UI[o.repuesto_estado].c, children: REPUESTO_UI[o.repuesto_estado].l }),
        o.resultado === "sin_solucion" && /* @__PURE__ */ jsx(Badge, { className: "bg-destructive text-destructive-foreground", children: "Sin solución" }),
        o.tiene_clave && /* @__PURE__ */ jsx(KeyRound, { className: "w-4 h-4 text-muted-foreground" }),
        o.estado === "en_taller" && o.tecnico_estado && /* @__PURE__ */ jsxs(Badge, { className: tecTermino(o.tecnico_estado) ? "bg-success text-success-foreground" : o.tecnico_estado === "esperando_confirmacion" ? "bg-warning text-warning-foreground" : "", variant: tecTermino(o.tecnico_estado) || o.tecnico_estado === "esperando_confirmacion" ? "default" : "outline", children: [
          "Técnico: ",
          tecTexto(o.tecnico_estado),
          tecTermino(o.tecnico_estado) ? " · revisar" : ""
        ] })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "text-sm", children: [
        /* @__PURE__ */ jsx("b", { children: o.cliente_nombre }),
        " · ",
        o.cliente_telefono,
        " · ",
        nombreLocal(locales, o.sucursal_id)
      ] }),
      /* @__PURE__ */ jsx("div", { className: "text-sm text-muted-foreground", children: o.falla }),
      /* @__PURE__ */ jsxs("div", { className: "text-xs text-muted-foreground", children: [
        "Ingresó ",
        fecha(o.created_at),
        o.terminada_at ? ` · Terminada ${fecha(o.terminada_at)}` : "",
        o.entregada_at ? ` · Entregada ${fecha(o.entregada_at)}` : ""
      ] })
    ] }) }, o.id)),
    abierta && /* @__PURE__ */ jsx(DetalleOrden, { orden: abierta, ses, local: nombreLocal(locales, abierta.sucursal_id), onClose: () => setAbierta(null), onCambio: () => {
      setAbierta(null);
      onCambio();
      setR((x) => x + 1);
    } })
  ] });
}
function Repuestos({
  ses,
  recarga,
  onCambio
}) {
  const [lista, setLista] = useState([]);
  const [locales, setLocales] = useState([]);
  const [prov, setProv] = useState({});
  const [r, setR] = useState(0);
  useEffect(() => {
    cargarLocales().then(setLocales);
  }, []);
  useEffect(() => {
    db.from("ordenes").select("*").in("repuesto_estado", ["a_pedir", "pedido"]).neq("estado", "entregada").order("confirmada_at", {
      ascending: true
    }).then(({
      data,
      error
    }) => {
      if (error) toast.error(error.message);
      setLista(data || []);
    });
  }, [recarga, r]);
  const cambiar = async (o, estado) => {
    const {
      error
    } = await db.from("ordenes").update({
      repuesto_estado: estado,
      repuesto_proveedor: prov[o.id] ?? o.repuesto_proveedor ?? null
    }).eq("id", o.id);
    if (error) return toast.error(error.message);
    toast.success(estado === "pedido" ? "Marcado como pedido" : "Marcado como llegado");
    setR((x) => x + 1);
    onCambio();
  };
  if (!ses.gestor) return null;
  return /* @__PURE__ */ jsxs("div", { className: "space-y-3", children: [
    lista.length === 0 && /* @__PURE__ */ jsx("p", { className: "text-sm text-muted-foreground text-center py-6", children: "No hay repuestos para pedir." }),
    lista.map((o) => /* @__PURE__ */ jsx(Card, { children: /* @__PURE__ */ jsxs(CardContent, { className: "p-3 space-y-2", children: [
      /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [
        /* @__PURE__ */ jsx("span", { className: "font-bold", children: o.numero }),
        /* @__PURE__ */ jsx(Badge, { className: REPUESTO_UI[o.repuesto_estado].c, children: REPUESTO_UI[o.repuesto_estado].l }),
        /* @__PURE__ */ jsx("span", { className: "text-sm", children: nombreLocal(locales, o.sucursal_id) })
      ] }),
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("b", { children: o.repuesto_desc || "—" }),
        " · ",
        o.calidad,
        " · ",
        equipoDe(o)
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "text-sm text-muted-foreground", children: [
        "Confirmada ",
        fecha(o.confirmada_at),
        " · Seña ",
        plata(o.sena),
        " · ",
        o.cliente_nombre,
        o.repuesto_proveedor ? ` · Proveedor: ${o.repuesto_proveedor}` : ""
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap gap-2 items-center", children: [
        o.repuesto_estado === "a_pedir" && /* @__PURE__ */ jsxs(Fragment, { children: [
          /* @__PURE__ */ jsx(Input, { className: "w-48", placeholder: "Proveedor (opcional)", value: prov[o.id] ?? "", onChange: (e) => setProv((p) => ({
            ...p,
            [o.id]: e.target.value
          })) }),
          /* @__PURE__ */ jsx(Button, { size: "sm", onClick: () => cambiar(o, "pedido"), children: "Marcar pedido" })
        ] }),
        /* @__PURE__ */ jsx(Button, { size: "sm", variant: "outline", onClick: () => cambiar(o, "llego"), children: "Llegó" })
      ] })
    ] }) }, o.id))
  ] });
}
function DetalleOrden({
  orden,
  ses,
  local,
  onClose,
  onCambio
}) {
  const [o, setO] = useState(orden);
  const [eventos, setEventos] = useState([]);
  const [urls, setUrls] = useState([]);
  const [modo, setModo] = useState("");
  const [diag, setDiag] = useState(orden.diagnostico || "");
  const [clave, setClave] = useState(null);
  const leer = async () => {
    const {
      data
    } = await db.from("ordenes").select("*").eq("id", orden.id).single();
    if (data) setO(data);
    const ev = await db.from("ordenes_eventos").select("*").eq("orden_id", orden.id).order("created_at");
    setEventos(ev.data || []);
  };
  useEffect(() => {
    leer();
  }, [orden.id]);
  useEffect(() => {
    const todas = [...o.fotos_ingreso || [], ...o.fotos_salida || []];
    if (!todas.length) return;
    supabase.storage.from("reclamos").createSignedUrls(todas, 3600).then(({
      data
    }) => setUrls((data || []).map((d) => d.signedUrl).filter(Boolean)));
  }, [o.fotos_ingreso, o.fotos_salida]);
  const actualizar = async (cambios, ok) => {
    const {
      error
    } = await db.from("ordenes").update(cambios).eq("id", o.id);
    if (error) {
      toast.error(error.message);
      return false;
    }
    toast.success(ok);
    return true;
  };
  const verClave = async () => {
    const {
      data,
      error
    } = await db.rpc("orden_ver_clave", {
      p_orden: o.id
    });
    if (error) return toast.error(error.message);
    setClave(data?.[0] || {
      pin: null,
      patron: null
    });
  };
  const avisarCliente = () => abrirWhatsApp(telWhatsApp(o.cliente_telefono), o.resultado === "sin_solucion" ? `Hola ${o.cliente_nombre}, te escribimos de MyPhone. Tu ${equipoDe(o)} (orden ${o.numero}) ya está para retirar en el local ${local}. Lamentablemente no tuvo solución. Cualquier consulta, escribinos.` : `Hola ${o.cliente_nombre}, te escribimos de MyPhone. Tu ${equipoDe(o)} (orden ${o.numero}) ya está listo para retirar en el local ${local}. Acordate de traer el comprobante.`);
  return /* @__PURE__ */ jsx(Dialog, { open: true, onOpenChange: (v) => !v && onClose(), children: /* @__PURE__ */ jsxs(DialogContent, { className: "max-w-2xl max-h-[92vh] overflow-y-auto", children: [
    /* @__PURE__ */ jsx(DialogHeader, { children: /* @__PURE__ */ jsxs(DialogTitle, { children: [
      "Orden ",
      o.numero,
      " · ",
      equipoDe(o)
    ] }) }),
    /* @__PURE__ */ jsxs("div", { className: "space-y-3 text-sm", children: [
      /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap gap-2", children: [
        /* @__PURE__ */ jsx(Badge, { children: o.estado === "en_taller" ? "En taller" : o.estado === "terminada" ? "Terminada" : "Entregada" }),
        /* @__PURE__ */ jsx(Badge, { variant: "outline", children: o.tipo_ingreso === "reparacion" ? "Reparación" : "Diagnóstico" }),
        o.repuesto_estado && /* @__PURE__ */ jsx(Badge, { className: REPUESTO_UI[o.repuesto_estado].c, children: REPUESTO_UI[o.repuesto_estado].l }),
        o.resultado && /* @__PURE__ */ jsx(Badge, { className: o.resultado === "reparada" ? "bg-success text-success-foreground" : "bg-destructive text-destructive-foreground", children: o.resultado === "reparada" ? "Reparada" : "Sin solución" })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1", children: [
        /* @__PURE__ */ jsx(Dato, { l: "Local", v: local }),
        /* @__PURE__ */ jsx(Dato, { l: "Vendedor", v: o.vendedor }),
        /* @__PURE__ */ jsx(Dato, { l: "Cliente", v: o.cliente_nombre }),
        /* @__PURE__ */ jsx(Dato, { l: "Teléfono", v: o.cliente_telefono }),
        o.cliente_direccion && /* @__PURE__ */ jsx(Dato, { l: "Dirección", v: o.cliente_direccion }),
        /* @__PURE__ */ jsx(Dato, { l: "Equipo", v: `${o.equipo_tipo} ${equipoDe(o)}` }),
        o.equipo_serie && /* @__PURE__ */ jsx(Dato, { l: "N° serie", v: o.equipo_serie }),
        /* @__PURE__ */ jsx(Dato, { l: "Ingresó", v: fecha(o.created_at) }),
        /* @__PURE__ */ jsx(Dato, { l: "Accesorios", v: o.accesorios || "Ninguno" }),
        o.presupuesto != null && /* @__PURE__ */ jsx(Dato, { l: "Presupuesto", v: plata(o.presupuesto) }),
        o.repuesto_desc && /* @__PURE__ */ jsx(Dato, { l: "Trabajo / repuesto", v: o.repuesto_desc }),
        o.calidad && /* @__PURE__ */ jsx(Dato, { l: "Calidad", v: o.calidad }),
        o.sena && /* @__PURE__ */ jsx(Dato, { l: "Seña", v: `${plata(o.sena)} · ${o.sena_forma_pago || "-"} · ${fechaCorta(o.sena_at)}` }),
        o.repuesto_proveedor && /* @__PURE__ */ jsx(Dato, { l: "Proveedor", v: o.repuesto_proveedor }),
        /* @__PURE__ */ jsx(Dato, { l: "PIN / patrón", v: o.tiene_clave ? "Cargado" : "No" })
      ] }),
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("b", { children: "Falla:" }),
        " ",
        o.falla
      ] }),
      (checklistTexto(o.ingreso_checklist) || o.ingreso_estado) && /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("b", { children: "Cómo ingresó:" }),
        " ",
        [checklistTexto(o.ingreso_checklist), o.ingreso_estado].filter(Boolean).join(". ")
      ] }),
      o.estado !== "en_taller" && /* @__PURE__ */ jsxs("div", { className: "rounded-md border p-2 space-y-1", children: [
        o.taller && /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("b", { children: "Taller:" }),
          " ",
          o.taller
        ] }),
        o.trabajo_realizado && /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("b", { children: "Qué se le hizo:" }),
          " ",
          o.trabajo_realizado
        ] }),
        o.informe && /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("b", { children: "Informe:" }),
          " ",
          o.informe
        ] }),
        o.costo_final != null && /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("b", { children: "Costo final:" }),
          " ",
          plata(o.costo_final)
        ] })
      ] }),
      o.estado === "entregada" && /* @__PURE__ */ jsxs("div", { className: "rounded-md border p-2 space-y-1", children: [
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("b", { children: "Retiró:" }),
          " ",
          o.retira_nombre,
          o.retira_dni ? ` · DNI ${o.retira_dni}` : "",
          " · ",
          fecha(o.entregada_at),
          " · entregó ",
          o.entregada_por
        ] }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("b", { children: "Saldo:" }),
          " ",
          plata(o.saldo),
          o.saldo_forma_pago ? ` · ${o.saldo_forma_pago}` : ""
        ] }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("b", { children: "Probado:" }),
          " ",
          FUNCIONES.filter(([k]) => o.prueba_funciones?.[k]).map(([, l]) => l).join(", ") || "—",
          o.prueba_obs ? ` · ${o.prueba_obs}` : ""
        ] })
      ] }),
      urls.length > 0 && /* @__PURE__ */ jsx("div", { className: "flex flex-wrap gap-2", children: urls.map((u) => /* @__PURE__ */ jsx("a", { href: u, target: "_blank", rel: "noreferrer", children: /* @__PURE__ */ jsx("img", { src: u, alt: "", className: "w-20 h-20 object-cover rounded-md border" }) }, u)) }),
      clave && /* @__PURE__ */ jsxs("div", { className: "rounded-md border border-warning p-2", children: [
        /* @__PURE__ */ jsx("b", { children: "PIN:" }),
        " ",
        clave.pin || "—",
        " · ",
        /* @__PURE__ */ jsx("b", { children: "Patrón:" }),
        " ",
        clave.patron ? clave.patron.split("-").join(" → ") : "—"
      ] }),
      o.estado === "en_taller" && o.tecnico_estado && /* @__PURE__ */ jsxs("div", { className: `rounded-md border-2 p-2 ${tecTermino(o.tecnico_estado) ? "border-success bg-success/10" : o.tecnico_estado === "esperando_confirmacion" ? "border-warning bg-warning/10" : ""}`, children: [
        /* @__PURE__ */ jsx("b", { children: "Técnico:" }),
        " ",
        tecTexto(o.tecnico_estado),
        o.tecnico_nombre ? ` (${o.tecnico_nombre})` : "",
        " · ",
        fecha(o.tecnico_actualizado_at),
        tecTermino(o.tecnico_estado) && /* @__PURE__ */ jsxs("div", { className: "text-sm", children: [
          "Probá el equipo y tocá ",
          /* @__PURE__ */ jsx("b", { children: "Terminar" }),
          " para pasarla a Terminadas."
        ] }),
        o.tecnico_estado === "esperando_confirmacion" && !o.confirmada && /* @__PURE__ */ jsxs("div", { className: "text-sm", children: [
          "Avisale el presupuesto al cliente. Si acepta, tocá ",
          /* @__PURE__ */ jsx("b", { children: "Cliente confirmó la reparación" }),
          "."
        ] })
      ] }),
      o.estado === "en_taller" && /* @__PURE__ */ jsxs("div", { className: "space-y-2", children: [
        /* @__PURE__ */ jsx(F, { label: "Diagnóstico / notas del técnico", children: /* @__PURE__ */ jsx(Textarea, { rows: 2, value: diag, onChange: (e) => setDiag(e.target.value) }) }),
        diag !== (o.diagnostico || "") && /* @__PURE__ */ jsx(Button, { size: "sm", variant: "outline", onClick: async () => {
          if (await actualizar({
            diagnostico: diag
          }, "Diagnóstico guardado")) leer();
        }, children: "Guardar diagnóstico" })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap gap-2", children: [
        /* @__PURE__ */ jsxs(Button, { size: "sm", variant: "outline", onClick: () => imprimirTicket(o, local), children: [
          /* @__PURE__ */ jsx(Printer, { className: "w-4 h-4 mr-1" }),
          "Imprimir ticket"
        ] }),
        o.estado === "en_taller" && /* @__PURE__ */ jsxs(Fragment, { children: [
          /* @__PURE__ */ jsxs(Button, { size: "sm", variant: "outline", onClick: () => setModo("clave"), children: [
            /* @__PURE__ */ jsx(KeyRound, { className: "w-4 h-4 mr-1" }),
            o.tiene_clave ? "Cambiar PIN / patrón" : "Cargar PIN / patrón"
          ] }),
          !o.tecnico_estado && /* @__PURE__ */ jsx(Button, { size: "sm", variant: "secondary", onClick: async () => {
            const {
              error
            } = await db.rpc("orden_enviar_tecnico", {
              p_id: o.id
            });
            if (error) return toast.error(error.message);
            toast.success("Enviada al técnico");
            leer();
          }, children: "Enviar al técnico" }),
          !o.confirmada && /* @__PURE__ */ jsx(Button, { size: "sm", onClick: () => setModo("confirmar"), children: "Cliente confirmó la reparación" }),
          /* @__PURE__ */ jsx(Button, { size: "sm", onClick: () => setModo("terminar"), children: "Terminar" })
        ] }),
        o.estado === "terminada" && /* @__PURE__ */ jsxs(Fragment, { children: [
          /* @__PURE__ */ jsxs(Button, { size: "sm", variant: "secondary", onClick: avisarCliente, children: [
            /* @__PURE__ */ jsx(MessageCircle, { className: "w-4 h-4 mr-1" }),
            "Avisar al cliente"
          ] }),
          /* @__PURE__ */ jsx(Button, { size: "sm", onClick: () => setModo("entregar"), children: "Entregar" }),
          ses.gestor && /* @__PURE__ */ jsx(Button, { size: "sm", variant: "ghost", onClick: async () => {
            if (await actualizar({
              estado: "en_taller"
            }, "Volvió a taller")) onCambio();
          }, children: "Volver a taller" })
        ] }),
        o.estado === "entregada" && /* @__PURE__ */ jsx(Button, { size: "sm", variant: "secondary", onClick: () => window.location.assign(`/app/reclamos?orden=${o.id}`), children: "Reingreso" }),
        ses.gestor && o.tiene_clave && !clave && /* @__PURE__ */ jsx(Button, { size: "sm", variant: "ghost", onClick: verClave, children: "Ver PIN / patrón" })
      ] }),
      modo === "clave" && /* @__PURE__ */ jsx(Card, { children: /* @__PURE__ */ jsx(CardContent, { className: "p-3", children: /* @__PURE__ */ jsx(CargarClave, { ordenId: o.id, onListo: () => {
        setModo("");
        leer();
      } }) }) }),
      modo === "confirmar" && /* @__PURE__ */ jsx(Confirmar, { o, onListo: () => {
        setModo("");
        leer();
      }, actualizar }),
      modo === "terminar" && /* @__PURE__ */ jsx(Terminar, { o, onListo: onCambio, actualizar }),
      modo === "entregar" && /* @__PURE__ */ jsx(Entregar, { o, ses, onListo: onCambio, actualizar }),
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("h3", { className: "font-semibold mt-2", children: "Historial" }),
        eventos.map((e) => /* @__PURE__ */ jsxs("div", { className: "text-xs text-muted-foreground", children: [
          fecha(e.created_at),
          " · ",
          e.autor,
          ": ",
          e.texto
        ] }, e.id))
      ] })
    ] })
  ] }) });
}
function Confirmar({
  o,
  onListo,
  actualizar
}) {
  const [c, setC] = useState({
    presupuesto: o.presupuesto != null ? String(o.presupuesto) : "",
    repuesto_desc: o.repuesto_desc || "",
    calidad: o.calidad || "",
    sena: "",
    sena_forma_pago: ""
  });
  const ok = async () => {
    const falta = [];
    if (aNumero(c.presupuesto) == null) falta.push("presupuesto");
    if (!c.repuesto_desc.trim()) falta.push("qué se va a hacer / repuesto");
    if (!c.calidad) falta.push("calidad");
    if (aNumero(c.sena) && !c.sena_forma_pago) falta.push("forma de pago de la seña");
    if (falta.length) return toast.error(`Falta completar: ${falta.join(", ")}`);
    const cambios = {
      confirmada: true,
      tipo_ingreso: "reparacion",
      presupuesto: aNumero(c.presupuesto),
      repuesto_desc: c.repuesto_desc.trim(),
      calidad: c.calidad
    };
    if (aNumero(c.sena)) {
      cambios.sena = aNumero(c.sena);
      cambios.sena_forma_pago = c.sena_forma_pago;
    }
    if (await actualizar(cambios, "Reparación confirmada")) onListo();
  };
  return /* @__PURE__ */ jsx(Card, { children: /* @__PURE__ */ jsxs(CardContent, { className: "p-3 grid grid-cols-1 sm:grid-cols-2 gap-3", children: [
    /* @__PURE__ */ jsx(F, { label: "Qué se va a hacer / repuesto *", full: true, children: /* @__PURE__ */ jsx(Input, { value: c.repuesto_desc, onChange: (e) => setC({
      ...c,
      repuesto_desc: e.target.value
    }) }) }),
    /* @__PURE__ */ jsx(F, { label: "Presupuesto *", children: /* @__PURE__ */ jsx(Input, { inputMode: "decimal", value: c.presupuesto, onChange: (e) => setC({
      ...c,
      presupuesto: e.target.value
    }) }) }),
    /* @__PURE__ */ jsx(F, { label: "Calidad *", children: /* @__PURE__ */ jsx(Elegir, { v: c.calidad, on: (v) => setC({
      ...c,
      calidad: v
    }), opciones: CALIDADES }) }),
    /* @__PURE__ */ jsx(F, { label: "Seña", children: /* @__PURE__ */ jsx(Input, { inputMode: "decimal", value: c.sena, onChange: (e) => setC({
      ...c,
      sena: e.target.value
    }) }) }),
    /* @__PURE__ */ jsx(F, { label: "Forma de pago", children: /* @__PURE__ */ jsx(Elegir, { v: c.sena_forma_pago, on: (v) => setC({
      ...c,
      sena_forma_pago: v
    }), opciones: FORMAS_PAGO }) }),
    /* @__PURE__ */ jsx("p", { className: "sm:col-span-2 text-sm text-muted-foreground", children: "Si lleva repuesto, pasa a la lista de Repuestos a pedir." }),
    /* @__PURE__ */ jsx("div", { className: "sm:col-span-2", children: /* @__PURE__ */ jsx(Button, { onClick: ok, children: "Confirmar reparación" }) })
  ] }) });
}
function Terminar({
  o,
  onListo,
  actualizar
}) {
  const [t, setT] = useState({
    resultado: o.tecnico_estado === "terminado" ? "reparada" : o.tecnico_estado === "sin_solucion" ? "sin_solucion" : "",
    taller: o.taller || o.tecnico_nombre || "",
    trabajo_realizado: o.trabajo_realizado || o.diagnostico || o.repuesto_desc || "",
    informe: "",
    costo_final: o.presupuesto != null ? String(o.presupuesto) : ""
  });
  const ok = async () => {
    const falta = [];
    if (!t.resultado) falta.push("si se reparó o no");
    if (!t.taller.trim()) falta.push("taller");
    if (t.resultado === "reparada" && !t.trabajo_realizado.trim()) falta.push("qué se le hizo");
    if (!t.informe.trim()) falta.push("informe para el cliente");
    if (falta.length) return toast.error(`Falta completar: ${falta.join(", ")}`);
    if (await actualizar({
      estado: "terminada",
      resultado: t.resultado,
      taller: t.taller.trim(),
      trabajo_realizado: t.trabajo_realizado.trim() || null,
      informe: t.informe.trim(),
      costo_final: aNumero(t.costo_final)
    }, "Orden terminada")) onListo();
  };
  return /* @__PURE__ */ jsx(Card, { children: /* @__PURE__ */ jsxs(CardContent, { className: "p-3 grid grid-cols-1 sm:grid-cols-2 gap-3", children: [
    /* @__PURE__ */ jsxs("div", { className: "sm:col-span-2 flex gap-2", children: [
      /* @__PURE__ */ jsx(Button, { type: "button", variant: t.resultado === "reparada" ? "default" : "outline", onClick: () => setT({
        ...t,
        resultado: "reparada"
      }), children: "Reparada" }),
      /* @__PURE__ */ jsx(Button, { type: "button", variant: t.resultado === "sin_solucion" ? "destructive" : "outline", onClick: () => setT({
        ...t,
        resultado: "sin_solucion"
      }), children: "Sin solución" })
    ] }),
    /* @__PURE__ */ jsx(F, { label: "Taller *", children: /* @__PURE__ */ jsx(Input, { placeholder: "Ej: Lucas, Illia, Tana", value: t.taller, onChange: (e) => setT({
      ...t,
      taller: e.target.value
    }) }) }),
    /* @__PURE__ */ jsx(F, { label: "Costo final", children: /* @__PURE__ */ jsx(Input, { inputMode: "decimal", value: t.costo_final, onChange: (e) => setT({
      ...t,
      costo_final: e.target.value
    }) }) }),
    /* @__PURE__ */ jsx(F, { label: `Qué se le hizo (todo lo que hizo el taller)${t.resultado === "reparada" ? " *" : ""}`, full: true, children: /* @__PURE__ */ jsx(Textarea, { rows: 2, value: t.trabajo_realizado, onChange: (e) => setT({
      ...t,
      trabajo_realizado: e.target.value
    }) }) }),
    /* @__PURE__ */ jsx(F, { label: "Informe para el cliente *", full: true, children: /* @__PURE__ */ jsx(Textarea, { rows: 2, placeholder: t.resultado === "sin_solucion" ? "Ej: la placa no tiene arreglo" : "Ej: sale ok, se probó carga y pantalla", value: t.informe, onChange: (e) => setT({
      ...t,
      informe: e.target.value
    }) }) }),
    /* @__PURE__ */ jsx("div", { className: "sm:col-span-2", children: /* @__PURE__ */ jsx(Button, { onClick: ok, children: "Pasar a Terminadas" }) })
  ] }) });
}
function Entregar({
  o,
  ses,
  onListo,
  actualizar
}) {
  const total = o.costo_final ?? o.presupuesto;
  const saldoSugerido = total != null ? Math.max(0, Number(total) - Number(o.sena || 0)) : "";
  const [e, setE] = useState({
    saldo: String(saldoSugerido),
    saldo_forma_pago: "",
    retira_nombre: o.cliente_nombre || "",
    retira_dni: "",
    prueba_obs: ""
  });
  const [pruebas, setPruebas] = useState({});
  const [conCliente, setConCliente] = useState(false);
  const [fotos, setFotos] = useState([]);
  const [g, setG] = useState(false);
  const ok = async () => {
    const falta = [];
    if (fotos.length === 0) falta.push("fotos de salida");
    if (!Object.values(pruebas).some(Boolean)) falta.push("prueba de funciones");
    if (!conCliente) falta.push("confirmar que se probó con el cliente");
    if ((aNumero(e.saldo) || 0) > 0 && !e.saldo_forma_pago) falta.push("forma de pago del saldo");
    if (!e.retira_nombre.trim()) falta.push("quién retira");
    if (!e.retira_dni.trim()) falta.push("DNI de quien retira");
    if (falta.length) return toast.error(`Falta completar: ${falta.join(", ")}`);
    setG(true);
    try {
      const rutas = await subirFotos(fotos, `${o.sucursal_id}/salida`);
      if (await actualizar({
        estado: "entregada",
        fotos_salida: rutas,
        prueba_funciones: pruebas,
        prueba_obs: e.prueba_obs.trim() || null,
        saldo: aNumero(e.saldo),
        saldo_forma_pago: e.saldo_forma_pago || null,
        retira_nombre: e.retira_nombre.trim(),
        retira_dni: e.retira_dni.trim(),
        entregada_por: ses.gestor ? ses.nombre : leerVendedor() || ses.nombre
      }, "Orden entregada")) onListo();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setG(false);
    }
  };
  return /* @__PURE__ */ jsx(Card, { children: /* @__PURE__ */ jsxs(CardContent, { className: "p-3 grid grid-cols-1 sm:grid-cols-2 gap-3", children: [
    /* @__PURE__ */ jsxs("div", { className: "sm:col-span-2 space-y-1", children: [
      /* @__PURE__ */ jsx(Label, { children: "Prueba de funciones con el cliente *" }),
      /* @__PURE__ */ jsx("div", { className: "grid grid-cols-2 gap-2", children: FUNCIONES.map(([k, l]) => /* @__PURE__ */ jsxs("label", { className: "flex items-center gap-2 text-sm rounded-md border p-2", children: [
        /* @__PURE__ */ jsx(Checkbox, { checked: !!pruebas[k], onCheckedChange: (v) => setPruebas((p) => ({
          ...p,
          [k]: !!v
        })) }),
        l,
        " OK"
      ] }, k)) })
    ] }),
    /* @__PURE__ */ jsx(F, { label: "Observaciones de la prueba", full: true, children: /* @__PURE__ */ jsx(Input, { value: e.prueba_obs, onChange: (x) => setE({
      ...e,
      prueba_obs: x.target.value
    }) }) }),
    /* @__PURE__ */ jsxs("label", { className: "sm:col-span-2 flex items-center gap-2 text-sm font-medium", children: [
      /* @__PURE__ */ jsx(Checkbox, { checked: conCliente, onCheckedChange: (v) => setConCliente(!!v) }),
      "Probé el equipo delante del cliente"
    ] }),
    /* @__PURE__ */ jsx("div", { className: "sm:col-span-2", children: /* @__PURE__ */ jsx(Label, { children: "Fotos de salida *" }) }),
    /* @__PURE__ */ jsx(Fotos, { fotos, setFotos, texto: "Sacar fotos de cómo sale" }),
    /* @__PURE__ */ jsx(F, { label: `Saldo${o.sena ? ` (seña ${plata(o.sena)})` : ""}`, children: /* @__PURE__ */ jsx(Input, { inputMode: "decimal", value: e.saldo, onChange: (x) => setE({
      ...e,
      saldo: x.target.value
    }) }) }),
    /* @__PURE__ */ jsx(F, { label: "Forma de pago del saldo", children: /* @__PURE__ */ jsx(Elegir, { v: e.saldo_forma_pago, on: (v) => setE({
      ...e,
      saldo_forma_pago: v
    }), opciones: FORMAS_PAGO }) }),
    /* @__PURE__ */ jsx(F, { label: "Quién retira *", children: /* @__PURE__ */ jsx(Input, { value: e.retira_nombre, onChange: (x) => setE({
      ...e,
      retira_nombre: x.target.value
    }) }) }),
    /* @__PURE__ */ jsx(F, { label: "DNI *", children: /* @__PURE__ */ jsx(Input, { inputMode: "numeric", value: e.retira_dni, onChange: (x) => setE({
      ...e,
      retira_dni: x.target.value
    }) }) }),
    /* @__PURE__ */ jsx("p", { className: "sm:col-span-2 text-sm text-muted-foreground", children: "Pedile el comprobante y que firme el retiro en el ticket." }),
    /* @__PURE__ */ jsx("div", { className: "sm:col-span-2", children: /* @__PURE__ */ jsx(Button, { onClick: ok, disabled: g, children: g ? "Guardando..." : "Entregar" }) })
  ] }) });
}
function PatronVer({
  patron
}) {
  const seq = patron.split("-").map(Number);
  return /* @__PURE__ */ jsx("div", { className: "grid grid-cols-3 gap-1.5 w-24", children: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
    const i = seq.indexOf(n);
    return /* @__PURE__ */ jsx("div", { className: `w-7 h-7 rounded-full border-2 flex items-center justify-center text-xs font-bold ${i >= 0 ? "bg-primary text-primary-foreground border-primary" : "border-muted-foreground/30"}`, children: i >= 0 ? i + 1 : "" }, n);
  }) });
}
function PantallaTecnico() {
  const [ver, setVer] = useState("activas");
  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [r, setR] = useState(0);
  useEffect(() => {
    setCargando(true);
    db.rpc("tecnico_mis_ordenes", {
      p_terminadas: ver === "terminadas"
    }).then(({
      data,
      error
    }) => {
      if (error) toast.error(error.message);
      setLista(data || []);
      setCargando(false);
    });
  }, [ver, r]);
  return /* @__PURE__ */ jsxs("div", { className: "space-y-4", children: [
    /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap items-center justify-between gap-2", children: [
      /* @__PURE__ */ jsx("h1", { className: "text-2xl font-bold", children: "Taller" }),
      /* @__PURE__ */ jsx(Button, { size: "icon", variant: "outline", onClick: () => setR((x) => x + 1), children: /* @__PURE__ */ jsx(RefreshCw, { className: "w-4 h-4" }) })
    ] }),
    /* @__PURE__ */ jsx(Tabs, { value: ver, onValueChange: (v) => setVer(v), children: /* @__PURE__ */ jsxs(TabsList, { className: "grid w-full grid-cols-2", children: [
      /* @__PURE__ */ jsx(TabsTrigger, { value: "activas", children: "Para hacer" }),
      /* @__PURE__ */ jsx(TabsTrigger, { value: "terminadas", children: "Terminadas (las revisa el local)" })
    ] }) }),
    cargando && /* @__PURE__ */ jsx("p", { className: "text-sm text-muted-foreground", children: "Cargando..." }),
    !cargando && lista.length === 0 && /* @__PURE__ */ jsx("p", { className: "text-sm text-muted-foreground text-center py-6", children: "No hay órdenes acá." }),
    lista.map((o) => /* @__PURE__ */ jsx(OrdenTecnico, { o, onCambio: () => setR((x) => x + 1) }, o.id))
  ] });
}
function OrdenTecnico({
  o,
  onCambio
}) {
  const [estado, setEstado] = useState(o.tecnico_estado);
  const [diag, setDiag] = useState(o.diagnostico || "");
  const [g, setG] = useState(false);
  const cambio = estado !== o.tecnico_estado || diag !== (o.diagnostico || "");
  const guardar = async () => {
    if (tecTermino(estado) && !diag.trim()) return toast.error("Escribí qué se le hizo o por qué no tiene solución");
    setG(true);
    const {
      error
    } = await db.rpc("tecnico_actualizar", {
      p_id: o.id,
      p_estado: estado,
      p_diagnostico: diag
    });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success("Guardado");
    onCambio();
  };
  return /* @__PURE__ */ jsx(Card, { children: /* @__PURE__ */ jsxs(CardContent, { className: "p-4 space-y-3", children: [
    /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [
      /* @__PURE__ */ jsx("span", { className: "text-xl font-bold", children: o.numero }),
      /* @__PURE__ */ jsx(Badge, { variant: "outline", children: o.local }),
      /* @__PURE__ */ jsx(Badge, { variant: "outline", children: o.tipo_ingreso === "reparacion" ? "Reparación" : "Diagnóstico" }),
      o.repuesto_estado && /* @__PURE__ */ jsx(Badge, { className: REPUESTO_UI[o.repuesto_estado].c, children: REPUESTO_UI[o.repuesto_estado].l }),
      o.tipo_ingreso === "diagnostico" && !o.confirmada && /* @__PURE__ */ jsx(Badge, { variant: "outline", children: "Sin confirmar" })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "text-lg font-semibold", children: [
      o.equipo_tipo,
      " ",
      [o.equipo_marca, o.equipo_modelo].filter(Boolean).join(" ")
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 text-sm", children: [
      /* @__PURE__ */ jsxs("div", { className: "space-y-1", children: [
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("b", { children: "Falla:" }),
          " ",
          o.falla
        ] }),
        o.repuesto_desc && /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("b", { children: "Trabajo:" }),
          " ",
          o.repuesto_desc,
          o.calidad ? ` · ${o.calidad}` : ""
        ] }),
        o.ingreso && /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("b", { children: "Cómo ingresó:" }),
          " ",
          o.ingreso
        ] }),
        o.accesorios && /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("b", { children: "Accesorios:" }),
          " ",
          o.accesorios
        ] }),
        o.equipo_serie && /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("b", { children: "N° serie:" }),
          " ",
          o.equipo_serie
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "text-xs text-muted-foreground", children: [
          "Recibida ",
          fecha(o.tecnico_asignada_at)
        ] })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "rounded-md border p-2 space-y-1 min-w-36", children: [
        /* @__PURE__ */ jsxs("div", { className: "text-xs font-semibold flex items-center gap-1", children: [
          /* @__PURE__ */ jsx(KeyRound, { className: "w-3 h-3" }),
          "Clave"
        ] }),
        !o.pin && !o.patron && /* @__PURE__ */ jsx("div", { className: "text-sm text-muted-foreground", children: "Sin cargar" }),
        o.pin && /* @__PURE__ */ jsx("div", { className: "text-lg font-mono font-bold", children: o.pin }),
        o.patron && /* @__PURE__ */ jsx(PatronVer, { patron: o.patron })
      ] })
    ] }),
    /* @__PURE__ */ jsx(F, { label: "Estado", children: /* @__PURE__ */ jsxs(Select, { value: estado, onValueChange: setEstado, children: [
      /* @__PURE__ */ jsx(SelectTrigger, { children: /* @__PURE__ */ jsx(SelectValue, {}) }),
      /* @__PURE__ */ jsx(SelectContent, { children: TECNICO_ESTADOS.map(([v, l]) => /* @__PURE__ */ jsx(SelectItem, { value: v, children: l }, v)) })
    ] }) }),
    estado === "esperando_confirmacion" && /* @__PURE__ */ jsx("p", { className: "text-sm rounded-md border border-warning bg-warning/10 p-2", children: "Escribí en el diagnóstico qué hay que hacer y el repuesto, así el local le pasa el presupuesto al cliente." }),
    /* @__PURE__ */ jsx(F, { label: tecTermino(estado) ? "Qué se le hizo / por qué no tiene solución *" : "Diagnóstico", children: /* @__PURE__ */ jsx(Textarea, { rows: 3, value: diag, onChange: (e) => setDiag(e.target.value) }) }),
    /* @__PURE__ */ jsx(Button, { onClick: guardar, disabled: g || !cambio, children: g ? "Guardando..." : "Guardar" })
  ] }) });
}
function Dato({
  l,
  v
}) {
  return /* @__PURE__ */ jsxs("div", { children: [
    /* @__PURE__ */ jsxs("span", { className: "text-muted-foreground", children: [
      l,
      ":"
    ] }),
    " ",
    v
  ] });
}
export {
  OrdenesPage as component
};
