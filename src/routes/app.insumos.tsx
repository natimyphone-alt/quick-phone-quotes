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
import { CheckCircle2, MessageCircle, RefreshCw, Send } from "lucide-react";
import { abrirWhatsApp } from "@/lib/whatsapp";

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
// Ceci hace las compras: limpieza, librería y otros insumos (las bolsas no)
const TEL_CECI = "5492995775158";
const esDeCeci = (item: string) =>
  [...LIMPIEZA, ...LIBRERIA].some(x => item === x || item.startsWith(x)) || item.startsWith("Ganchos de abrochadora") || item.startsWith("Tóner");
const itemsCeci = (p: any) => (p.items || []).filter(esDeCeci) as string[];
const tieneParaCeci = (p: any) => itemsCeci(p).length > 0 || !!(p.otros || "").trim();
function mensajeCeci(p: any, local: string) {
  const lineas = itemsCeci(p).map(i => `• ${i}`);
  if ((p.otros || "").trim()) lineas.push(`• Otros: ${p.otros.trim()}`);
  const cuando = new Date(p.created_at).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
  return `Hola Ceci! *${local.toUpperCase()}* pidió:\n${lineas.join("\n")}\n\n(Pedido del ${cuando}${p.pedido_por ? ` · ${p.pedido_por}` : ""})`;
}
const enviarACeci = (p: any, local: string) => abrirWhatsApp(TEL_CECI, mensajeCeci(p, local));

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
  const [tildados, setTildados] = useState<Record<string, boolean>>({});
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
    db.from("pedidos_insumos").select("*").order("created_at", { ascending: false }).limit(60)
      .then(({ data, error }: any) => { if (error) toast.error(error.message); setLista(data || []); });
  }, [r]);

  const nombreLocal = (id: any) => locales.find(l => l.id === String(id))?.nombre || "-";
  const gancho = local ? ganchoDe(nombreLocal(local)) : null;
  const itemGancho = `Ganchos de abrochadora${gancho ? ` N° ${gancho}` : ""}`;
  // Si el local no tiene un número de gancho fijo, lo escriben
  const pideToner = LIBRERIA.some(i => i.startsWith("Tóner") && tildados[i]);
  const items = [...LIMPIEZA, ...LIBRERIA, itemGancho, ...BOLSAS].filter(i => tildados[i])
    .map(i => (i === itemGancho && !gancho && ganchoNum.trim() ? `${i} N° ${ganchoNum.trim()}` : i))
    .map(i => (i.startsWith("Tóner") && impresora.trim() ? `${i} (impresora: ${impresora.trim()})` : i));

  const enviar = async () => {
    if (!local) return toast.error("Elegí el local");
    if (items.length === 0 && !otros.trim()) return toast.error("Tildá al menos un insumo o escribí en Otros");
    if (pideToner && !impresora.trim()) return toast.error("Escribí el modelo de la impresora para el tóner");
    setEnviando(true);
    const { data: nuevo, error } = await db.from("pedidos_insumos").insert({
      sucursal_id: Number(local), items, otros: otros.trim() || null,
      pedido_por: (typeof localStorage !== "undefined" && localStorage.getItem("pendientes_vendedor")) || nombre || user?.email,
    }).select().single();
    setEnviando(false);
    if (error) return toast.error(error.message);
    if (nuevo && tieneParaCeci(nuevo)) {
      toast.success("Pedido enviado. Ahora mandáselo a Ceci por WhatsApp", {
        duration: 15000,
        action: { label: "Enviar a Ceci", onClick: () => enviarACeci(nuevo, nombreLocal(nuevo.sucursal_id)) },
      });
    } else {
      toast.success("Pedido enviado");
    }
    setTildados({}); setOtros(""); setGanchoNum(""); setImpresora(""); setR(x => x + 1);
  };
  const marcarEnviado = async (id: number) => {
    if (!confirm("¿Marcar este pedido como enviado? Al local le llega el aviso.")) return;
    const { error } = await db.rpc("insumos_marcar_enviado", { p_id: id });
    if (error) return toast.error(error.message);
    toast.success("Marcado como enviado");
    setR(x => x + 1);
  };
  const marcarPedido = async (id: number) => {
    const { error } = await db.rpc("insumos_marcar_pedido", { p_id: id });
    if (error) return toast.error(error.message);
    toast.success("Marcado como insumos pedidos");
    setR(x => x + 1);
  };

  const Lista = ({ titulo, items }: { titulo: string; items: string[] }) => (
    <div className="space-y-2">
      <h3 className="font-semibold">{titulo}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {items.map(i => (
          <label key={i} className="flex items-center gap-2 text-sm rounded-md border p-2 cursor-pointer">
            <Checkbox checked={!!tildados[i]} onCheckedChange={v => setTildados(t => ({ ...t, [i]: !!v }))} />{i}
          </label>
        ))}
      </div>
    </div>
  );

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
          {!gancho && tildados[itemGancho] && (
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

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{deposito ? "Pedidos de los locales" : "Pedidos"}</h2>
        <Button size="icon" variant="outline" onClick={() => setR(x => x + 1)}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      {lista.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay pedidos.</p>}
      {lista.map(p => (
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
            <div className="text-sm">{(p.items || []).join(" · ")}</div>
            {p.otros && <div className="text-sm"><b>Otros:</b> {p.otros}</div>}
            {p.estado === "pedido" && <div className="text-xs text-muted-foreground flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Pedidos por {p.marcado_por} · {fecha(p.marcado_at)}</div>}
            {p.estado === "enviado" && <div className="text-xs text-muted-foreground flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Enviado por {p.enviado_por} · {fecha(p.enviado_at)}</div>}
            <div className="flex flex-wrap gap-2">
              {!deposito && p.estado !== "enviado" && tieneParaCeci(p) && (
                <Button size="sm" variant="outline" className="border-success text-success" onClick={() => enviarACeci(p, nombreLocal(p.sucursal_id))}>
                  <MessageCircle className="w-4 h-4 mr-1" />Enviar a Ceci
                </Button>
              )}
              {admin && p.estado === "pendiente" && <Button size="sm" variant="outline" onClick={() => marcarPedido(p.id)}>Marcar insumos pedidos</Button>}
              {(deposito || admin) && p.estado !== "enviado" && <Button size="sm" onClick={() => marcarEnviado(p.id)}><Send className="w-4 h-4 mr-1" />Marcar enviado</Button>}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
