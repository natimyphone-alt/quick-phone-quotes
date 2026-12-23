import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { SoloSi } from "@/components/SoloSi";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { useEsNuevo } from "@/lib/novedades";
import { abrirWhatsApp } from "@/lib/whatsapp";
import { CheckCircle2, MessageCircle, Minus, Plus, RefreshCw, Send } from "lucide-react";

export const Route = createFileRoute("/app/insumos")({
  component: () => <SoloSi seccion="insumos"><InsumosPage /></SoloSi>,
});

const db = supabase as any;

const LIMPIEZA = [
  "Lavandina", "Líquido de pisos", "Bolsas de basura", "Insecticida", "Bobina de papel", "Perfume",
  "Mopa", "Franela", "Rejilla", "Jabón de mano", "Alcohol en gel", "Alcohol líquido",
];
const LIBRERIA = [
  "Marcador permanente rojo", "Marcador permanente verde", "Marcador permanente negro", "Marcador permanente azul",
  "Lapicera", "Cinta de papel", "Cinta de embalar", "Hojas A4", "Tóner Samsung 2020", "Tóner HP", "Rollos de posnet",
];
const BOLSAS = [
  "Bolsa friselina 20x25", "Bolsa friselina 45x40", "Bolsas de residuos", "Bolsas de cartulina",
  "Bolsa polietileno 25x35", "Bolsa polietileno 40x50",
];

// Proveedor de limpieza: un solo WhatsApp con todos los locales
const TEL_LIMPIEZA = "5492994085284";
const CUIT = "30-71956172-8";
function direccionDe(local: string) {
  const n = local.toLowerCase();
  if (n.includes("avenida") || n.includes("argentina")) return "Avenida Argentina y San Martín, MyPhone";
  if (n.includes("paseo")) return "Paseo de la Patagonia, 3er piso, local de MyPhone";
  if (n.includes("roca")) return "Roca 98, MyPhone";
  if (n.includes("perito") || n.includes("moreno")) return "Perito Moreno 101, local MyPhone";
  return `MyPhone ${local}`;
}

// Cantidad guardada en el texto: "Lavandina x2"
const separar = (item: string) => {
  const m = item.match(/^(.*) x(\d+)$/);
  return m ? { nombre: m[1], cant: Number(m[2]) } : { nombre: item, cant: 1 };
};
const esLimpieza = (item: string) => LIMPIEZA.includes(separar(item).nombre);
const itemsLimpieza = (p: any) => (p.items || []).filter(esLimpieza) as string[];
const itemsResto = (p: any) => (p.items || []).filter((i: string) => !esLimpieza(i)) as string[];
// Pedidos de antes de separar por grupo
const esViejo = (p: any) => p.tiene_limpieza == null && p.tiene_libreria == null;
const conLimpieza = (p: any) => !esViejo(p) && !!p.tiene_limpieza;
const conLibreria = (p: any) => esViejo(p) || !!p.tiene_libreria;

// Número de gancho de abrochadora de cada local
function ganchoDe(local: string) {
  const n = local.toLowerCase();
  if (n.includes("roca")) return 64;
  if (n.includes("perito") || n.includes("moreno")) return 50;
  if (n.includes("paseo")) return 64;
  if (n.includes("avenida") || n.includes("argentina")) return 24;
  return null;
}

type Local = { id: string; nombre: string };
const fecha = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short", hour12: false }) : "—");

function InsumosPage() {
  const esNuevo = useEsNuevo("insumos");
  const { user, rol, sucursalId, nombre } = useAuth();
  const [locales, setLocales] = useState<Local[]>([]);
  const [local, setLocal] = useState("");
  const [cant, setCant] = useState<Record<string, number>>({});
  const [otros, setOtros] = useState("");
  const [ganchoNum, setGanchoNum] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [lista, setLista] = useState<any[]>([]);
  const [r, setR] = useState(0);
  const admin = rol === "administrador";
  const gestor = admin || rol === "encargado";
  const deposito = rol === "deposito";
  const [impresora, setImpresora] = useState("");

  useEffect(() => {
    db.rpc("reclamos_sucursales").then(({ data }: any) =>
      setLocales((data || []).map((x: any) => ({ id: String(x.id), nombre: x.nombre }))));
  }, []);
  useEffect(() => { if (!gestor && sucursalId) setLocal(String(sucursalId)); }, [gestor, sucursalId]);
  useEffect(() => {
    db.from("pedidos_insumos").select("*").order("created_at", { ascending: false }).limit(80)
      .then(({ data, error }: any) => { if (error) toast.error(error.message); setLista(data || []); });
  }, [r]);

  const nombreLocal = (id: any) => locales.find(l => l.id === String(id))?.nombre || "-";
  const gancho = local ? ganchoDe(nombreLocal(local)) : null;
  const itemGancho = `Ganchos de abrochadora${gancho ? ` N° ${gancho}` : ""}`;
  const pideToner = LIBRERIA.some(i => i.startsWith("Tóner") && cant[i]);
  const items = [...LIMPIEZA, ...LIBRERIA, itemGancho, ...BOLSAS].filter(i => cant[i] > 0)
    .map(i => {
      let t = i;
      if (i === itemGancho && !gancho && ganchoNum.trim()) t = `${i} N° ${ganchoNum.trim()}`;
      if (i.startsWith("Tóner") && impresora.trim()) t = `${i} (impresora: ${impresora.trim()})`;
      return cant[i] > 1 ? `${t} x${cant[i]}` : t;
    });

  const enviar = async () => {
    if (!local) return toast.error("Elegí el local");
    if (items.length === 0 && !otros.trim()) return toast.error("Tildá al menos un insumo o escribí en Otros");
    if (pideToner && !impresora.trim()) return toast.error("Escribí el modelo de la impresora para el tóner");
    const limpieza = items.some(esLimpieza);
    const libreria = items.some(i => !esLimpieza(i)) || !!otros.trim();
    setEnviando(true);
    const { error } = await db.from("pedidos_insumos").insert({
      sucursal_id: Number(local), items, otros: otros.trim() || null,
      tiene_limpieza: limpieza, tiene_libreria: libreria,
      pedido_por: (typeof localStorage !== "undefined" && localStorage.getItem("pendientes_vendedor")) || nombre || user?.email,
    });
    setEnviando(false);
    if (error) return toast.error(error.message);
    toast.success("Pedido enviado");
    setCant({}); setOtros(""); setGanchoNum(""); setImpresora(""); setR(x => x + 1);
  };
  const marcarGrupo = async (id: number, grupo: "limpieza" | "libreria") => {
    const txt = grupo === "limpieza" ? "toda la limpieza" : "toda la librería, bolsas y otros";
    if (!confirm(`¿Marcar ${txt} de este pedido como enviado?`)) return;
    const { error } = await db.rpc("insumos_marcar_grupo", { p_id: id, p_grupo: grupo });
    if (error) return toast.error(error.message);
    toast.success("Marcado como enviado");
    setR(x => x + 1);
  };
  const marcarItem = async (id: number, item: string, enviado: boolean) => {
    const { error } = await db.rpc("insumos_marcar_item", { p_id: id, p_item: item, p_enviado: enviado });
    if (error) return toast.error(error.message);
    setR(x => x + 1);
  };
  // Un producto con su tilde de enviado
  const Producto = ({ p, item, texto, puede }: { p: any; item: string; texto: string; puede: boolean }) => {
    const env = (p.items_enviados || {})[item];
    return (
      <div className={`flex flex-wrap items-center gap-2 rounded px-2 py-1 text-sm ${env ? "bg-success/10" : ""}`}>
        <span className={`flex-1 ${env ? "line-through text-muted-foreground" : ""}`}>{texto}</span>
        {env ? (
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-success" />{env.por} · {fecha(env.at)}
            {puede && p.estado !== "enviado" && <button className="underline ml-1" onClick={() => marcarItem(p.id, item, false)}>deshacer</button>}
          </span>
        ) : puede && p.estado !== "enviado" ? (
          <Button size="sm" variant="outline" className="h-7" onClick={() => marcarItem(p.id, item, true)}>Enviado</Button>
        ) : (
          <span className="text-xs text-muted-foreground">Falta</span>
        )}
      </div>
    );
  };
  const marcarEnviadoViejo = async (id: number) => {
    if (!confirm("¿Marcar este pedido como enviado? Al local le llega el aviso.")) return;
    const { error } = await db.rpc("insumos_marcar_enviado", { p_id: id });
    if (error) return toast.error(error.message);
    toast.success("Marcado como enviado");
    setR(x => x + 1);
  };

  // Limpieza que falta pedir al proveedor (todos los locales juntos)
  const paraProveedor = lista.filter(p => conLimpieza(p) && !p.limpieza_pedida_at && !p.limpieza_enviada_at && p.estado !== "enviado");
  const pedirProveedor = async () => {
    const porLocal = new Map<string, Map<string, number>>();
    for (const p of paraProveedor) {
      const loc = nombreLocal(p.sucursal_id);
      if (!porLocal.has(loc)) porLocal.set(loc, new Map());
      const m = porLocal.get(loc)!;
      for (const it of itemsLimpieza(p)) {
        const { nombre: n, cant: c } = separar(it);
        m.set(n, (m.get(n) || 0) + c);
      }
    }
    const bloques = [...porLocal.entries()].map(([loc, m]) =>
      `*${direccionDe(loc)}*\n` + [...m.entries()].map(([n, c]) => `• ${n} ${c}`).join("\n"));
    const msj = `Hola! Les paso el pedido de MyPhone:\n\n${bloques.join("\n\n")}\n\nCUIT ${CUIT}\nGracias!`;
    abrirWhatsApp(TEL_LIMPIEZA, msj);
    setTimeout(async () => {
      if (!confirm("¿Ya le mandaste el WhatsApp al proveedor?\n\nSi tocás Aceptar, esos pedidos quedan como \"Limpieza pedida al proveedor\".")) return;
      const { error } = await db.rpc("insumos_limpieza_pedida", { p_ids: paraProveedor.map(p => p.id) });
      if (error) return toast.error(error.message);
      toast.success("Limpieza marcada como pedida al proveedor");
      setR(x => x + 1);
    }, 800);
  };

  const Lista = ({ titulo, items }: { titulo: string; items: string[] }) => (
    <div className="space-y-2">
      <h3 className="font-semibold">{titulo}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {items.map(i => {
          const c = cant[i] || 0;
          return (
            <div key={i} className={`flex items-center gap-2 text-sm rounded-md border p-2 ${c ? "border-primary bg-primary/5" : ""}`}>
              <label className="flex items-center gap-2 flex-1 cursor-pointer">
                <Checkbox checked={c > 0} onCheckedChange={v => setCant(t => ({ ...t, [i]: v ? 1 : 0 }))} />{i}
              </label>
              {c > 0 && (
                <div className="flex items-center gap-1">
                  <Button type="button" size="icon" variant="outline" className="h-7 w-7" onClick={() => setCant(t => ({ ...t, [i]: Math.max(0, c - 1) }))}><Minus className="w-3 h-3" /></Button>
                  <span className="w-6 text-center font-semibold">{c}</span>
                  <Button type="button" size="icon" variant="outline" className="h-7 w-7" onClick={() => setCant(t => ({ ...t, [i]: c + 1 }))}><Plus className="w-3 h-3" /></Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  // Depósito solo ve los pedidos que tienen algo para él
  const visibles = deposito ? lista.filter(conLibreria) : lista;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Pedido de insumos</h1>
      {!deposito && <Card>
        <CardHeader><CardTitle>Tildá lo que falta</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {gestor && (
            <div className="space-y-1 max-w-xs">
              <Label>Local</Label>
              <Select value={local} onValueChange={setLocal}>
                <SelectTrigger><SelectValue placeholder="Elegí el local" /></SelectTrigger>
                <SelectContent>{locales.map(l => <SelectItem key={l.id} value={l.id}>{l.nombre}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <Lista titulo="Limpieza" items={LIMPIEZA} />
          <Lista titulo="Librería" items={[...LIBRERIA, itemGancho]} />
          {pideToner && (
            <div className="flex flex-wrap items-center gap-2 text-sm rounded-md border-2 border-warning p-2">
              <span>Modelo de la impresora *</span>
              <Input className="w-56" value={impresora} onChange={e => setImpresora(e.target.value)} placeholder="Ej: Samsung M2020" />
            </div>
          )}
          {!gancho && cant[itemGancho] > 0 && (
            <div className="flex items-center gap-2 text-sm">
              <span>N° de gancho:</span>
              <Input className="w-24" value={ganchoNum} onChange={e => setGanchoNum(e.target.value)} placeholder="Ej: 24/6" />
            </div>
          )}
          <Lista titulo="Bolsas" items={BOLSAS} />
          <div className="space-y-1">
            <Label>Otros insumos</Label>
            <Textarea rows={2} placeholder="Escribí lo que no está en la lista" value={otros} onChange={e => setOtros(e.target.value)} />
          </div>
          <Button onClick={enviar} disabled={enviando} className="w-full h-11"><Send className="w-4 h-4 mr-1" />{enviando ? "Enviando..." : `Enviar pedido${items.length ? ` (${items.length})` : ""}`}</Button>
        </CardContent>
      </Card>}

      {admin && paraProveedor.length > 0 && (
        <Card className="border-2 border-success">
          <CardContent className="p-3 space-y-2">
            <div className="font-semibold">Limpieza para pedir al proveedor</div>
            <p className="text-sm text-muted-foreground">
              {paraProveedor.length} pedido{paraProveedor.length === 1 ? "" : "s"} de {[...new Set(paraProveedor.map(p => nombreLocal(p.sucursal_id)))].join(", ")}.
              Se arma un solo WhatsApp con la dirección de cada local y el CUIT.
            </p>
            <Button className="w-full" onClick={pedirProveedor}><MessageCircle className="w-4 h-4 mr-1" />Pedir limpieza al proveedor</Button>
          </CardContent>
        </Card>
      )}

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{deposito ? "Pedidos de los locales" : "Pedidos"}</h2>
        <Button size="icon" variant="outline" onClick={() => setR(x => x + 1)}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      {visibles.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay pedidos.</p>}
      {visibles.map(p => {
        const viejo = esViejo(p);
        const limp = itemsLimpieza(p);
        const resto = itemsResto(p);
        return (
          <Card key={p.id}>
            <CardContent className="p-3 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{nombreLocal(p.sucursal_id)}</span>
                {esNuevo(p.created_at, p.pedido_at) && <Badge className="bg-destructive text-destructive-foreground">Nuevo</Badge>}
                {p.estado === "enviado"
                  ? <Badge className="bg-success text-success-foreground">Enviado</Badge>
                  : p.estado === "pedido"
                  ? <Badge className="bg-primary text-primary-foreground">Insumos pedidos</Badge>
                  : <Badge className="bg-warning text-warning-foreground">Pendiente</Badge>}
                <span className="text-xs text-muted-foreground">{fecha(p.created_at)}{p.pedido_por ? ` · ${p.pedido_por}` : ""}</span>
              </div>

              {viejo ? (
                <>
                  <div className="text-sm">{(p.items || []).join(" · ")}</div>
                  {p.otros && <div className="text-sm"><b>Otros:</b> {p.otros}</div>}
                  {p.estado === "enviado" && <div className="text-xs text-muted-foreground flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Enviado por {p.enviado_por} · {fecha(p.enviado_at)}</div>}
                  {(deposito || admin) && p.estado !== "enviado" && (
                    <Button size="sm" onClick={() => marcarEnviadoViejo(p.id)}><Send className="w-4 h-4 mr-1" />Marcar enviado</Button>
                  )}
                </>
              ) : (
                <>
                  {conLimpieza(p) && !deposito && (
                    <div className="rounded-md border p-2 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <b>Limpieza</b>
                        {p.limpieza_enviada_at
                          ? <Badge className="bg-success text-success-foreground">Enviada</Badge>
                          : p.limpieza_pedida_at
                          ? <Badge className="bg-primary text-primary-foreground">Pedida al proveedor</Badge>
                          : <Badge className="bg-warning text-warning-foreground">Pendiente</Badge>}
                      </div>
                      <div className="space-y-0.5">{limp.map(i => { const s = separar(i); return <Producto key={i} p={p} item={i} texto={`${s.nombre} ${s.cant}`} puede={admin} />; })}</div>
                      {p.limpieza_pedida_at && !p.limpieza_enviada_at && <div className="text-xs text-muted-foreground">Pedida por {p.limpieza_pedida_por} · {fecha(p.limpieza_pedida_at)}</div>}
                      {p.limpieza_enviada_at && <div className="text-xs text-muted-foreground flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Enviada por {p.limpieza_enviada_por} · {fecha(p.limpieza_enviada_at)}</div>}
                      {admin && !p.limpieza_enviada_at && p.estado !== "enviado" && (
                        <Button size="sm" variant="outline" onClick={() => marcarGrupo(p.id, "limpieza")}><Send className="w-4 h-4 mr-1" />Toda la limpieza enviada</Button>
                      )}
                    </div>
                  )}
                  {conLibreria(p) && (
                    <div className="rounded-md border p-2 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <b>Librería, bolsas y otros</b>
                        {p.libreria_enviada_at
                          ? <Badge className="bg-success text-success-foreground">Enviada</Badge>
                          : <Badge className="bg-warning text-warning-foreground">Pendiente</Badge>}
                      </div>
                      <div className="space-y-0.5">
                        {resto.map(i => { const s = separar(i); return <Producto key={i} p={p} item={i} texto={s.cant > 1 ? `${s.nombre} ${s.cant}` : s.nombre} puede={deposito || admin} />; })}
                        {p.otros && <Producto p={p} item="__otros" texto={`Otros: ${p.otros}`} puede={deposito || admin} />}
                      </div>
                      {p.libreria_enviada_at && <div className="text-xs text-muted-foreground flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Enviada por {p.libreria_enviada_por} · {fecha(p.libreria_enviada_at)}</div>}
                      {(deposito || admin) && !p.libreria_enviada_at && p.estado !== "enviado" && (
                        <Button size="sm" variant="outline" onClick={() => marcarGrupo(p.id, "libreria")}><Send className="w-4 h-4 mr-1" />Todo enviado</Button>
                      )}
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
