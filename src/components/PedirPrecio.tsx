import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useEsNuevo } from "@/lib/novedades";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Plus, RefreshCw, Send, Trash2, X } from "lucide-react";

// Pedir precio de un repuesto que no aparece en el catálogo.
// El local pide; administración responde con hasta 3 opciones.
const db = supabase as any;
type Precarga = { marca: string; modelo: string; repuesto: string; orden?: string };
const REPUESTOS = ["Módulo", "Tapa", "Batería", "Placa de carga", "Pin de carga", "Cámara", "Vidrio de cámara", "Flex"];
const CLAVE_VENDEDOR = "pendientes_vendedor";
const plata = (n: any) => "$" + Math.round(Number(n) || 0).toLocaleString("es-AR");
const fechaHora = (s?: string | null) =>
  s ? new Date(s).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }) : "—";

// Minutos de horario de proveedores (lun-vie 9-17, sáb 9-13) desde que se pidió
function minutosHabiles(desde: string, hasta = new Date()) {
  let total = 0;
  const d = new Date(desde);
  const dia = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  while (dia.getTime() <= hasta.getTime()) {
    const dow = dia.getDay();
    if (dow !== 0) {
      const abre = new Date(dia); abre.setHours(9, 0, 0, 0);
      const cierra = new Date(dia); cierra.setHours(dow === 6 ? 13 : 17, 0, 0, 0);
      const ini = Math.max(abre.getTime(), d.getTime());
      const fin = Math.min(cierra.getTime(), hasta.getTime());
      if (fin > ini) total += (fin - ini) / 60000;
    }
    dia.setDate(dia.getDate() + 1);
  }
  return total;
}
const alerta = (p: any): "" | "amarillo" | "rojo" => {
  if (p.respondido_at) return "";
  const m = minutosHabiles(p.created_at);
  return m >= 120 ? "rojo" : m >= 60 ? "amarillo" : "";
};

export function PedirPrecio({ precarga }: { precarga?: Precarga | null }) {
  const { isAdmin, rol } = useAuth();
  const admin = isAdmin || rol === "administrador";
  const [lista, setLista] = useState<any[] | null>(null);
  const [r, setR] = useState(0);
  const [ahora, setAhora] = useState(0);
  useEffect(() => {
    db.rpc("precio_lista").then(({ data, error }: any) => { if (error) toast.error(error.message); setLista(data || []); });
  }, [r]);
  // Los colores se recalculan solos cada minuto
  useEffect(() => { const t = setInterval(() => setAhora(x => x + 1), 60000); return () => clearInterval(t); }, []);
  const pendientes = (lista || []).filter(p => !p.respondido_at);
  const respondidos = (lista || []).filter(p => p.respondido_at);
  return (
    <div className="space-y-4" data-t={ahora}>
      {!admin && <FormPedido precarga={precarga} onPedido={() => setR(x => x + 1)} />}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{admin ? `Sin responder (${pendientes.length})` : "Mis pedidos"}</h2>
        <Button size="icon" variant="outline" onClick={() => setR(x => x + 1)}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      <p className="text-xs text-muted-foreground">Los precios se pasan de lunes a viernes de 9 a 17 hs y los sábados de 9 a 13 hs. Fuera de ese horario se responden el siguiente día hábil.</p>
      {lista === null && <p className="text-muted-foreground">Cargando...</p>}
      {lista && lista.length === 0 && <p className="text-sm text-muted-foreground">No hay pedidos de precio.</p>}
      {pendientes.map(p => <TarjetaPedido key={p.id} p={p} admin={admin} onCambio={() => setR(x => x + 1)} />)}
      {admin
        ? <Respondidos lista={respondidos} onCambio={() => setR(x => x + 1)} />
        : respondidos.map(p => <TarjetaPedido key={p.id} p={p} admin={admin} onCambio={() => setR(x => x + 1)} />)}
    </div>
  );
}

// Respondidos (admins): pestañas por local + buscador por modelo
const ORDEN_LOCALES = ["Avenida", "Perito", "Roca", "Paseo"];
const sinTildes = (t: any) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const esDelLocal = (p: any, l: string) => !l || sinTildes(p.local).includes(sinTildes(l));
function Respondidos({ lista, onCambio }: { lista: any[]; onCambio: () => void }) {
  const [local, setLocal] = useState("");
  const [q, setQ] = useState("");
  if (!lista.length) return null;
  const conocidos = (n: string) => ORDEN_LOCALES.some(l => esDelLocal({ local: n }, l));
  const otros = [...new Set(lista.map(p => p.local).filter((n: string) => n && !conocidos(n)))].sort() as string[];
  const nombres = [...ORDEN_LOCALES, ...otros];
  const palabras = sinTildes(q).split(/\s+/).filter(Boolean);
  const coincide = (p: any) => {
    const texto = sinTildes([p.marca, p.modelo, p.repuesto, p.orden_numero].join(" "));
    return palabras.every(w => texto.includes(w));
  };
  const visibles = lista.filter(p => esDelLocal(p, local) && coincide(p));
  const pestana = (v: string, titulo: string) => {
    const n = lista.filter(p => esDelLocal(p, v)).length;
    return (
      <button key={v || "todos"} type="button" onClick={() => setLocal(v)}
        className={`px-3 py-2 rounded-md text-sm font-semibold border-2 whitespace-nowrap ${local === v ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted"}`}>
        {titulo}<span className={`ml-1.5 text-xs rounded-full px-1.5 ${local === v ? "bg-white/25" : "bg-muted"}`}>{n}</span>
      </button>
    );
  };
  return (
    <div className="space-y-3 pt-2">
      <h2 className="text-lg font-semibold">Respondidos</h2>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {pestana("", "TODOS")}
        {nombres.map(l => pestana(l, l.toUpperCase()))}
      </div>
      <div className="relative">
        <Input placeholder="Buscar modelo (ej: A04, iphone 11)" value={q} onChange={e => setQ(e.target.value)} className="pr-9" />
        {q && (
          <button type="button" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground" aria-label="Borrar búsqueda">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      {visibles.length === 0 && <p className="text-sm text-muted-foreground">No hay respondidos que coincidan.</p>}
      {visibles.map(p => <TarjetaPedido key={p.id} p={p} admin onCambio={onCambio} />)}
    </div>
  );
}

// Base de precios ya consultados: la ven todos. Vigente hasta 15 días.
export function PreciosConsultados() {
  const { isAdmin, rol } = useAuth();
  const admin = isAdmin || rol === "administrador";
  const [lista, setLista] = useState<any[] | null>(null);
  const [q, setQ] = useState("");
  const [r, setR] = useState(0);
  const [enviando, setEnviando] = useState<number | null>(null);
  useEffect(() => {
    db.rpc("precio_base").then(({ data, error }: any) => { if (error) toast.error(error.message); setLista(data || []); });
  }, [r]);
  const palabras = sinTildes(q).split(/\s+/).filter(Boolean);
  const visibles = (lista || []).filter(p => {
    const texto = sinTildes([p.marca, p.modelo, p.repuesto].join(" "));
    return palabras.every(w => texto.includes(w));
  });
  const confirmar = async (p: any) => {
    setEnviando(p.id);
    let vendedor = "";
    try { vendedor = localStorage.getItem(CLAVE_VENDEDOR) || ""; } catch { /* sin almacenamiento */ }
    const { error } = await db.rpc("precio_confirmar", { p_id: p.id, p_pedido_por: vendedor });
    setEnviando(null);
    if (error) return toast.error(error.message);
    toast.success("Listo: pedimos confirmar el precio. Te avisamos cuando responda administración.");
    setR(x => x + 1);
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Precios consultados</h2>
        <Button size="icon" variant="outline" onClick={() => setR(x => x + 1)}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      <p className="text-xs text-muted-foreground">Precios que ya pasó administración. Valen por 15 días: después hay que confirmar si siguen vigentes.</p>
      <div className="relative">
        <Input placeholder="Buscar modelo o repuesto (ej: A04, iphone 11 pin)" value={q} onChange={e => setQ(e.target.value)} className="pr-9" />
        {q && (
          <button type="button" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground" aria-label="Borrar búsqueda">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      {lista === null && <p className="text-muted-foreground">Cargando...</p>}
      {lista && visibles.length === 0 && <p className="text-sm text-muted-foreground">{q ? "No hay precios de eso todavía: pedilo en la solapa Pedir precio." : "Todavía no hay precios consultados."}</p>}
      {visibles.map(p => (
        <Card key={p.id} className={p.vigente ? "" : "border-warning/60"}>
          <CardContent className="p-3 space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-base">{p.marca} {p.modelo}</span>
              <Badge variant="outline">{p.repuesto}</Badge>
              {p.vigente
                ? <Badge className="bg-success text-success-foreground">Vigente</Badge>
                : <Badge className="bg-warning text-warning-foreground">Consultar si sigue vigente</Badge>}
            </div>
            <div className="rounded-md border p-2 space-y-1 bg-muted/40">
              {(p.opciones || []).map((o: any, i: number) => (
                <div key={i} className="flex justify-between gap-2"><span>{o.calidad || `Opción ${i + 1}`}</span><b className={p.vigente ? "" : "text-muted-foreground"}>{plata(o.precio)}</b></div>
              ))}
              {p.comentario && <div className="italic">{p.comentario}</div>}
              <div className="text-xs text-muted-foreground">
                Pasado el {fechaHora(p.respondido_at)} · {p.dias === 0 ? "hoy" : p.dias === 1 ? "hace 1 día" : `hace ${p.dias} días`}
              </div>
            </div>
            {!p.vigente && !admin && (
              p.confirmando
                ? <p className="text-xs font-semibold text-muted-foreground">Ya se pidió confirmar este precio: esperando respuesta.</p>
                : <Button size="sm" className="w-full" disabled={enviando === p.id} onClick={() => confirmar(p)}>
                    <Send className="w-4 h-4 mr-1" />{enviando === p.id ? "Enviando..." : "Confirmar precio"}
                  </Button>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function FormPedido({ precarga, onPedido, conTitulo = true }: { precarga?: Precarga | null; onPedido: () => void; conTitulo?: boolean }) {
  const [marca, setMarca] = useState(precarga?.marca || "");
  const [modelo, setModelo] = useState(precarga?.modelo || "");
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [libre, setLibre] = useState("");
  const [orden, setOrden] = useState(precarga?.orden || "");
  const [g, setG] = useState(false);
  // Lo que viene de "no aparece en el catálogo" (por ejemplo, "Módulo")
  const cargar = (p: Precarga) => {
    setMarca(p.marca); setModelo(p.modelo); setOrden(p.orden || "");
    if (REPUESTOS.includes(p.repuesto)) { setElegidos([p.repuesto]); setLibre(""); } else { setElegidos([]); setLibre(p.repuesto); }
  };
  useEffect(() => { if (precarga) cargar(precarga); }, [precarga ? JSON.stringify(precarga) : ""]);
  const tocar = (x: string) => setElegidos(e => e.includes(x) ? e.filter(y => y !== x) : [...e, x]);
  const repuesto = [elegidos.join(" + "), libre.trim()].filter(Boolean).join(" · ");
  const pedir = async () => {
    if (!marca.trim() || !modelo.trim()) return toast.error("Completá marca y modelo");
    if (!repuesto) return toast.error("Elegí o escribí qué repuesto necesitás");
    setG(true);
    let vendedor = "";
    try { vendedor = localStorage.getItem(CLAVE_VENDEDOR) || ""; } catch { /* sin almacenamiento */ }
    const { error } = await db.rpc("precio_pedir", { p_marca: marca, p_modelo: modelo, p_repuesto: repuesto, p_pedido_por: vendedor, p_orden: orden.trim() || null });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success("Pedido enviado: te avisamos cuando esté el precio");
    setMarca(""); setModelo(""); setElegidos([]); setLibre(""); setOrden("");
    onPedido();
  };
  const fijaOrden = !!precarga?.orden && !conTitulo;
  const contenido = (
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1"><Label>Marca *</Label><Input value={marca} onChange={e => setMarca(e.target.value)} placeholder="Samsung" /></div>
          <div className="space-y-1"><Label>Modelo *</Label><Input value={modelo} onChange={e => setModelo(e.target.value)} placeholder="A15" /></div>
          <div className="space-y-1"><Label>N° de orden (si es de una orden)</Label>
            <Input value={orden} disabled={fijaOrden} onChange={e => setOrden(e.target.value.toUpperCase())} placeholder="0012R" /></div>
        </div>
        <div className="space-y-1">
          <Label>Repuestos * <span className="font-normal text-muted-foreground">(podés elegir varios)</span></Label>
          <div className="flex flex-wrap gap-2">
            {REPUESTOS.map(x => (
              <Button key={x} type="button" size="sm" variant={elegidos.includes(x) ? "default" : "outline"} onClick={() => tocar(x)}>
                {elegidos.includes(x) ? "✓ " : ""}{x}
              </Button>
            ))}
          </div>
        </div>
        <div className="space-y-1">
          <Label>Otro repuesto o aclaración</Label>
          <Input value={libre} onChange={e => setLibre(e.target.value)} placeholder="Ej: módulo con marco, color azul, botón de encendido" />
        </div>
        {repuesto && <p className="text-sm"><b>Se pide:</b> {repuesto}</p>}
        <Button className="w-full h-11" disabled={g} onClick={pedir}><Send className="w-4 h-4 mr-1" />{g ? "Enviando..." : "Pedir precio"}</Button>
      </div>
  );
  if (!conTitulo) return contenido;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Pedir precio</CardTitle>
        <CardDescription>Para los repuestos que no aparecen en el catálogo, o para una orden que está en taller.</CardDescription>
      </CardHeader>
      <CardContent>{contenido}</CardContent>
    </Card>
  );
}

function TarjetaPedido({ p, admin, onCambio }: { p: any; admin: boolean; onCambio: () => void }) {
  const esNuevo = useEsNuevo("presupuestos");
  const a = alerta(p);
  const [ops, setOps] = useState<{ calidad: string; precio: string }[]>([{ calidad: "", precio: "" }]);
  const [comentario, setComentario] = useState("");
  const [g, setG] = useState(false);
  const responder = async () => {
    const validas = ops.filter(o => o.calidad.trim() || o.precio);
    if (validas.some(o => !(Number(o.precio) > 0))) return toast.error("Poné el precio de cada opción");
    if (validas.length === 0 && !comentario.trim()) return toast.error("Cargá al menos un precio o un comentario");
    setG(true);
    const { error } = await db.rpc("precio_responder", {
      p_id: p.id, p_opciones: validas.map(o => ({ calidad: o.calidad.trim(), precio: Number(o.precio) })), p_comentario: comentario,
    });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success(`Respondido: le avisamos a ${p.local || "el local"}`);
    onCambio();
  };
  const borrar = async () => {
    if (!confirm(`¿Borrar el pedido de precio de ${p.marca} ${p.modelo} (${p.repuesto})${p.local ? ` de ${p.local}` : ""}?\n\nNo se puede deshacer.`)) return;
    setG(true);
    const { error } = await db.rpc("precio_borrar", { p_id: p.id });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success("Pedido borrado");
    onCambio();
  };
  return (
    <Card className={a === "rojo" ? "border-2 border-destructive bg-destructive/5" : a === "amarillo" ? "border-2 border-warning bg-warning/10" : ""}>
      <CardContent className="p-3 space-y-2 text-sm">
        {a && (
          <div className={`rounded-md px-3 py-1.5 font-semibold ${a === "rojo" ? "bg-destructive text-destructive-foreground" : "bg-warning text-warning-foreground"}`}>
            {a === "rojo" ? "Sin responder hace más de 2 horas" : "Sin responder hace más de 1 hora"}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-base">{p.marca} {p.modelo}</span>
          <Badge variant="outline">{p.repuesto}</Badge>
          {p.local && <Badge variant="outline">{p.local}</Badge>}
          {p.orden_numero && <Badge className="bg-primary text-primary-foreground">Orden {p.orden_numero}</Badge>}
          {p.anterior_at && <Badge variant="outline" className="border-primary text-primary">Confirmar precio</Badge>}
          {p.respondido_at ? <Badge className="bg-success text-success-foreground">Respondido</Badge> : <Badge className="bg-warning text-warning-foreground">Esperando precio</Badge>}
          {esNuevo(p.created_at, p.respondido_at) && <Badge className="bg-destructive text-destructive-foreground">Nuevo</Badge>}
          {admin && (
            <Button size="icon" variant="ghost" className="ml-auto h-8 w-8 text-destructive" title="Borrar pedido" disabled={g} onClick={borrar}>
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
        </div>
        <div className="text-xs text-muted-foreground">Pedido {fechaHora(p.created_at)}{p.pedido_por ? ` · ${p.pedido_por}` : ""}</div>

        {p.anterior_at && !p.respondido_at && (
          <div className="rounded-md border border-dashed p-2 space-y-1">
            <div className="text-xs text-muted-foreground">Precio anterior ({fechaHora(p.anterior_at)}):</div>
            {(p.anterior_opciones || []).map((o: any, i: number) => (
              <div key={i} className="flex justify-between gap-2"><span>{o.calidad || `Opción ${i + 1}`}</span><b>{plata(o.precio)}</b></div>
            ))}
            {admin && (
              <Button size="sm" variant="outline" onClick={() => setOps((p.anterior_opciones || []).slice(0, 3).map((o: any) => ({ calidad: o.calidad || "", precio: String(Math.round(Number(o.precio) || 0)) })))}>
                Sigue igual (cargar estos precios)
              </Button>
            )}
          </div>
        )}

        {p.respondido_at && (
          <div className="rounded-md border p-2 space-y-1 bg-muted/40">
            {(p.opciones || []).map((o: any, i: number) => (
              <div key={i} className="flex justify-between gap-2"><span>{o.calidad || `Opción ${i + 1}`}</span><b>{plata(o.precio)}</b></div>
            ))}
            {p.comentario && <div className="italic">{p.comentario}</div>}
            <div className="text-xs text-muted-foreground">Respondido {fechaHora(p.respondido_at)}{p.respondido_por ? ` · ${p.respondido_por}` : ""}</div>
          </div>
        )}

        {admin && !p.respondido_at && (
          <div className="space-y-2 pt-1">
            {ops.map((o, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <Input className="flex-1 min-w-32" placeholder="Calidad (ej: Original)" value={o.calidad}
                  onChange={e => setOps(ops.map((x, j) => j === i ? { ...x, calidad: e.target.value } : x))} />
                <span>$</span>
                <Input className="w-32" inputMode="numeric" placeholder="Precio" value={o.precio}
                  onChange={e => setOps(ops.map((x, j) => j === i ? { ...x, precio: e.target.value.replace(/[^\d]/g, "") } : x))} />
                {ops.length > 1 && <Button size="icon" variant="ghost" onClick={() => setOps(ops.filter((_, j) => j !== i))}><X className="w-4 h-4" /></Button>}
              </div>
            ))}
            {ops.length < 3 && <Button size="sm" variant="outline" onClick={() => setOps([...ops, { calidad: "", precio: "" }])}><Plus className="w-3 h-3 mr-1" />Otra opción</Button>}
            <Textarea rows={2} placeholder="Comentario (opcional): demora, disponibilidad..." value={comentario} onChange={e => setComentario(e.target.value)} />
            <Button disabled={g} onClick={responder}><Send className="w-4 h-4 mr-1" />{g ? "Enviando..." : "Responder al local"}</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
