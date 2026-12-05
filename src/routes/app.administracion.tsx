import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { TextoFormateado } from "@/components/TextoFormateado";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useEsNuevo } from "@/lib/novedades";
import { CheckCircle2, RefreshCw, Send, Trash2 } from "lucide-react";

export const Route = createFileRoute("/app/administracion")({
  component: AdministracionPage,
});

const db = supabase as any;
const fechaHora = (s?: string | null) =>
  s ? new Date(s).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short", hour12: false }) : "—";
// El nombre del vendedor de turno queda guardado en este aparato (el mismo que usa Órdenes)
const leerNombre = () => { try { return localStorage.getItem("pendientes_vendedor") || ""; } catch { return ""; } };

function AdministracionPage() {
  const { rol, isAdmin, loading } = useAuth();
  if (loading || rol === null) return <p className="text-muted-foreground">Cargando...</p>;
  if (rol === "tecnico" || rol === "") return <p className="text-muted-foreground">Esta sección no está disponible para tu usuario.</p>;
  const admin = isAdmin || rol === "administrador";
  const gestor = admin || rol === "encargado";
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Administración</h1>
      <Tabs defaultValue="avisos">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="avisos">Avisos</TabsTrigger>
          <TabsTrigger value="tarjetas">Tarjetas</TabsTrigger>
        </TabsList>
        <TabsContent value="avisos"><Avisos admin={admin} gestor={gestor} /></TabsContent>
        <TabsContent value="tarjetas"><Tarjetas admin={admin} /></TabsContent>
      </Tabs>
    </div>
  );
}

// ---------------------------------------------------------------- Avisos
function Avisos({ admin, gestor }: { admin: boolean; gestor: boolean }) {
  const [lista, setLista] = useState<any[] | null>(null);
  const [r, setR] = useState(0);
  useEffect(() => {
    db.rpc("avisos_lista").then(({ data, error }: any) => { if (error) toast.error(error.message); setLista(data || []); });
  }, [r]);
  const recargar = () => setR(x => x + 1);
  return (
    <div className="space-y-4 pt-2">
      {admin && <NuevoAviso onPublicado={recargar} />}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{admin ? "Avisos enviados" : "Avisos para tu local"}</h2>
        <Button size="icon" variant="outline" onClick={recargar}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      {lista === null && <p className="text-muted-foreground">Cargando...</p>}
      {lista?.length === 0 && <p className="text-sm text-muted-foreground">No hay avisos.</p>}
      {lista?.map(a => <TarjetaAviso key={a.id} a={a} admin={admin} gestor={gestor} onCambio={recargar} />)}
    </div>
  );
}

function NuevoAviso({ onPublicado }: { onPublicado: () => void }) {
  const [locales, setLocales] = useState<{ id: string; nombre: string }[]>([]);
  const [titulo, setTitulo] = useState("");
  const [cuerpo, setCuerpo] = useState("");
  const [elegidos, setElegidos] = useState<Record<string, boolean>>({});
  const [g, setG] = useState(false);
  useEffect(() => {
    db.rpc("reclamos_sucursales").then(({ data }: any) =>
      setLocales((data || []).map((x: any) => ({ id: String(x.id), nombre: x.nombre }))));
  }, []);
  const ids = locales.filter(l => elegidos[l.id]).map(l => Number(l.id));
  const todos = locales.length > 0 && ids.length === locales.length;
  const publicar = async () => {
    if (!titulo.trim()) return toast.error("Falta el título");
    if (ids.length === 0) return toast.error("Elegí al menos un local");
    if (!confirm(`¿Enviar el aviso a ${todos ? "todos los locales" : `${ids.length} local(es)`}?`)) return;
    setG(true);
    const { error } = await db.rpc("avisos_publicar", { p_titulo: titulo.trim(), p_cuerpo: cuerpo.trim(), p_sucursales: ids });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success("Aviso enviado");
    setTitulo(""); setCuerpo(""); setElegidos({});
    onPublicado();
  };
  return (
    <Card>
      <CardHeader><CardTitle className="text-lg">Nuevo aviso a los locales</CardTitle>
        <CardDescription>Les llega una notificación y tienen que confirmar que lo leyeron, con su nombre.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1"><Label>Título</Label><Input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Ej: Cambio de horario el feriado" /></div>
        <div className="space-y-1">
          <Label>Mensaje</Label>
          <Textarea rows={4} value={cuerpo} onChange={e => setCuerpo(e.target.value)} />
          <p className="text-xs text-muted-foreground">Para resaltar: **negrita**. Para una lista, empezá cada renglón con "- ".</p>
        </div>
        <div className="space-y-2">
          <Label>Para qué locales</Label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant={todos ? "default" : "outline"}
              onClick={() => setElegidos(todos ? {} : Object.fromEntries(locales.map(l => [l.id, true])))}>Todos</Button>
            {locales.map(l => (
              <label key={l.id} className="flex items-center gap-2 text-sm rounded-md border px-2 py-1 cursor-pointer">
                <Checkbox checked={!!elegidos[l.id]} onCheckedChange={v => setElegidos(x => ({ ...x, [l.id]: !!v }))} />{l.nombre}
              </label>
            ))}
          </div>
        </div>
        <Button className="w-full h-11" disabled={g} onClick={publicar}><Send className="w-4 h-4 mr-1" />{g ? "Enviando..." : "Enviar aviso"}</Button>
      </CardContent>
    </Card>
  );
}

function TarjetaAviso({ a, admin, gestor, onCambio }: { a: any; admin: boolean; gestor: boolean; onCambio: () => void }) {
  const [nombre, setNombre] = useState(leerNombre());
  const [g, setG] = useState(false);
  const esNuevo = useEsNuevo("administracion");
  const lecturas: any[] = a.lecturas || [];
  const leidos = lecturas.filter(l => l.leido_at).length;
  const confirmar = async () => {
    if (!nombre.trim()) return toast.error("Escribí tu nombre");
    setG(true);
    const { error } = await db.rpc("avisos_confirmar", { p_id: a.id, p_nombre: nombre.trim() });
    setG(false);
    if (error) return toast.error(error.message);
    toast.success("Lectura confirmada");
    onCambio();
  };
  const borrar = async () => {
    if (!confirm("¿Borrar este aviso? Los locales dejan de verlo.")) return;
    const { error } = await db.rpc("avisos_borrar", { p_id: a.id });
    if (error) return toast.error(error.message);
    onCambio();
  };
  const sinLeer = !gestor && !a.leido_at;
  return (
    <Card className={sinLeer ? "border-2 border-warning" : ""}>
      <CardContent className="p-4 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-semibold flex items-center gap-2">{a.titulo}{esNuevo(a.created_at) && <Badge className="bg-destructive text-destructive-foreground">Nuevo</Badge>}</div>
            <div className="text-xs text-muted-foreground">{fechaHora(a.created_at)}{a.creado_por ? ` · ${a.creado_por}` : ""}</div>
          </div>
          {admin && <Button size="icon" variant="ghost" onClick={borrar} title="Borrar"><Trash2 className="w-4 h-4" /></Button>}
        </div>
        <TextoFormateado texto={a.cuerpo} />
        {gestor ? (
          <div className="space-y-1">
            <Badge className={leidos === lecturas.length ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"}>
              Leído por {leidos} de {lecturas.length} locales
            </Badge>
            <div className="rounded-md border divide-y text-sm">
              {lecturas.map((l, i) => (
                <div key={i} className="flex flex-wrap justify-between gap-2 px-3 py-1.5">
                  <span className="font-medium">{l.local}</span>
                  {l.leido_at
                    ? <span className="text-success flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />{l.leido_por} · {fechaHora(l.leido_at)}</span>
                    : <span className="text-destructive">Sin leer</span>}
                </div>
              ))}
            </div>
          </div>
        ) : a.leido_at ? (
          <div className="text-sm text-success flex items-center gap-1"><CheckCircle2 className="w-4 h-4" />Leído por {a.leido_por} · {fechaHora(a.leido_at)}</div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Input className="max-w-xs" placeholder="Tu nombre" value={nombre} onChange={e => setNombre(e.target.value)} />
            <Button disabled={g} onClick={confirmar}><CheckCircle2 className="w-4 h-4 mr-1" />Leído</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------- Tarjetas
function Tarjetas({ admin }: { admin: boolean }) {
  const [t, setT] = useState<any>(null);
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState("");
  const [r, setR] = useState(0);
  useEffect(() => {
    db.rpc("hub_texto", { p_clave: "tarjetas" }).then(({ data, error }: any) => {
      if (error) toast.error(error.message);
      setT((data || [])[0] || { contenido: "" });
    });
  }, [r]);
  const guardar = async () => {
    if (!confirm("¿Guardar? A los locales les llega un aviso de que se actualizaron las promos.")) return;
    const { error } = await db.rpc("hub_texto_guardar", { p_clave: "tarjetas", p_contenido: texto });
    if (error) return toast.error(error.message);
    toast.success("Promos actualizadas");
    setEditando(false); setR(x => x + 1);
  };
  if (!t) return <p className="text-muted-foreground pt-2">Cargando...</p>;
  return (
    <Card className="mt-2">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Promos y planes de tarjetas</CardTitle>
        {t.actualizado_por && <CardDescription>Actualizado el {fechaHora(t.actualizado_at)} por {t.actualizado_por}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-3">
        {editando ? (
          <>
            <Textarea rows={16} value={texto} onChange={e => setTexto(e.target.value)} className="font-mono text-xs"
              placeholder={"## Diciembre\n- **Visa Banco Patagonia**: 3 cuotas sin interés, jueves\n- **Naranja**: plan Z\n\n| Tarjeta | Cuotas | Recargo |\n|---|---|---|\n| Visa | 6 | 10% |"} />
            <p className="text-xs text-muted-foreground">Formato: "## " para un título · "- " para una lista · **negrita** · también podés armar una tabla con | como en el ejemplo.</p>
            <div className="flex gap-2">
              <Button onClick={guardar}>Guardar</Button>
              <Button variant="outline" onClick={() => setEditando(false)}>Cancelar</Button>
            </div>
          </>
        ) : (
          <>
            {t.contenido?.trim()
              ? <TextoFormateado texto={t.contenido} />
              : <p className="text-sm text-muted-foreground">Todavía no se cargaron las promos de este mes.</p>}
            {admin && <Button variant="outline" onClick={() => { setTexto(t.contenido || ""); setEditando(true); }}>Editar promos</Button>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
