import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { comprimirImagen, subirFoto } from "@/lib/fotos";
import { DIAS, diaTxt, fechaHora, hora, iso, lunesDe, sumarDias, porFecha, type FilaHorario } from "@/lib/organizacion";
import { TextoFormateado } from "@/components/TextoFormateado";
import { FotosComunicado } from "@/components/FotosComunicado";
import { HorarioSemanas } from "@/components/HorarioSemanas";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import {
  CheckCircle2, ChevronLeft, ChevronRight, Copy, ImagePlus, Plus, RefreshCw, Send, Trash2, UserPlus, X,
} from "lucide-react";

export const Route = createFileRoute("/app/organizacion")({
  component: OrganizacionPage,
});

const db = supabase as any;
type Local = { id: string; nombre: string };
type Empleado = { id: string; nombre: string; activo: boolean; created_at: string; baja_at: string | null; debe_cambiar_clave?: boolean };

function OrganizacionPage() {
  const { isAdmin, loading, rol } = useAuth();
  const [locales, setLocales] = useState<Local[]>([]);
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [r, setR] = useState(0);
  const recargar = () => setR(x => x + 1);

  useEffect(() => {
    if (!isAdmin) return;
    db.rpc("reclamos_sucursales").then(({ data }: any) =>
      setLocales((data || []).map((x: any) => ({ id: String(x.id), nombre: x.nombre }))));
  }, [isAdmin]);
  useEffect(() => {
    if (!isAdmin) return;
    db.rpc("org_empleados").then(({ data, error }: any) => { if (error) toast.error(error.message); setEmpleados(data || []); });
  }, [isAdmin, r]);

  if (loading || rol === null) return <p className="text-muted-foreground">Cargando...</p>;
  if (!isAdmin) return <p className="text-muted-foreground">Esta sección es solo para administradores.</p>;
  const activos = empleados.filter(e => e.activo);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Organización institucional</h1>
      <Tabs defaultValue="comunicados">
        <TabsList className="grid w-full h-auto gap-1 grid-cols-2 sm:grid-cols-4">
          <TabsTrigger value="comunicados">Comunicados</TabsTrigger>
          <TabsTrigger value="horarios">Horarios</TabsTrigger>
          <TabsTrigger value="documentos">Reglamento y protocolo</TabsTrigger>
          <TabsTrigger value="empleados">Empleados</TabsTrigger>
        </TabsList>
        <TabsContent value="comunicados"><Comunicados empleados={activos} /></TabsContent>
        <TabsContent value="horarios"><Horarios empleados={activos} locales={locales} /></TabsContent>
        <TabsContent value="documentos"><Documentos /></TabsContent>
        <TabsContent value="empleados"><Empleados empleados={empleados} recargar={recargar} /></TabsContent>
      </Tabs>
    </div>
  );
}

// Lista "quién leyó"
function ListaLecturas({ lecturas }: { lecturas: { nombre: string; leido_at: string | null }[] }) {
  const leidos = lecturas.filter(l => l.leido_at).length;
  const [ver, setVer] = useState(false);
  return (
    <div className="space-y-1">
      <button type="button" onClick={() => setVer(v => !v)} className="text-sm">
        <Badge className={leidos === lecturas.length && lecturas.length > 0 ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"}>
          Leído por {leidos} de {lecturas.length}
        </Badge>
        <span className="ml-2 text-xs text-primary underline">{ver ? "Ocultar" : "Ver quién"}</span>
      </button>
      {ver && (
        <div className="rounded-md border divide-y text-sm">
          {lecturas.length === 0 && <div className="px-3 py-2 text-muted-foreground">Todavía no hay empleados cargados.</div>}
          {lecturas.map((l, i) => (
            <div key={i} className="flex justify-between gap-2 px-3 py-1.5">
              <span>{l.nombre}</span>
              {l.leido_at
                ? <span className="text-success flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />{fechaHora(l.leido_at)}</span>
                : <span className="text-destructive">Sin leer</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Comunicados
function Comunicados({ empleados }: { empleados: Empleado[] }) {
  const [titulo, setTitulo] = useState("");
  const [cuerpo, setCuerpo] = useState("");
  const [fotos, setFotos] = useState<File[]>([]);
  const [todos, setTodos] = useState(true);
  const [elegidos, setElegidos] = useState<Record<string, boolean>>({});
  const [enviando, setEnviando] = useState(false);
  const [lista, setLista] = useState<any[] | null>(null);
  const [r, setR] = useState(0);

  useEffect(() => {
    db.rpc("org_comunicados_admin").then(({ data, error }: any) => { if (error) toast.error(error.message); setLista(data || []); });
  }, [r]);

  const destinatarios = todos ? [] : empleados.filter(e => elegidos[e.id]).map(e => e.id);
  const publicar = async () => {
    if (!titulo.trim()) return toast.error("Falta el título");
    if (!todos && destinatarios.length === 0) return toast.error("Elegí al menos un empleado");
    const a = todos ? "todos los empleados" : `${destinatarios.length} empleado(s)`;
    if (!confirm(`¿Publicar el comunicado para ${a}? Les llega un aviso y tienen que confirmar la lectura.`)) return;
    setEnviando(true);
    try {
      const rutas: string[] = [];
      for (let i = 0; i < fotos.length; i++) {
        rutas.push(await subirFoto(await comprimirImagen(fotos[i]), `comunicados/${Date.now()}-${i}.jpg`));
      }
      const { error } = await db.rpc("org_publicar_comunicado", {
        p_titulo: titulo.trim(), p_cuerpo: cuerpo.trim(), p_fotos: rutas, p_destinatarios: destinatarios,
      });
      if (error) throw new Error(error.message);
      toast.success("Comunicado publicado");
      setTitulo(""); setCuerpo(""); setFotos([]); setElegidos({}); setTodos(true); setR(x => x + 1);
    } catch (e: any) {
      toast.error(e?.message || String(e));
    } finally {
      setEnviando(false);
    }
  };
  const borrar = async (id: number) => {
    if (!confirm("¿Borrar este comunicado? Los empleados dejan de verlo.")) return;
    const { error } = await db.rpc("org_borrar_comunicado", { p_id: id });
    if (error) return toast.error(error.message);
    setR(x => x + 1);
  };

  return (
    <div className="space-y-4 pt-2">
      <Card>
        <CardHeader><CardTitle className="text-lg">Nuevo comunicado</CardTitle>
          <CardDescription>Todos los comunicados son de lectura obligatoria: el empleado no puede usar la sección hasta confirmarlo.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <Label>Título</Label>
            <Input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Por ejemplo: Feriado del 8 de diciembre" />
          </div>
          <div className="space-y-1">
            <Label>Texto</Label>
            <Textarea rows={5} value={cuerpo} onChange={e => setCuerpo(e.target.value)} />
            <p className="text-xs text-muted-foreground">Para resaltar: **negrita**. Para una lista, empezá cada renglón con "- ".</p>
          </div>
          <div className="space-y-1">
            <Label>Fotos (opcional)</Label>
            <label className="flex items-center gap-2 text-sm cursor-pointer w-fit rounded-md border px-3 py-2">
              <ImagePlus className="w-4 h-4" />Agregar fotos
              <input type="file" accept="image/*" multiple className="hidden"
                onChange={e => { setFotos(f => [...f, ...Array.from(e.target.files || [])]); e.target.value = ""; }} />
            </label>
            {fotos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {fotos.map((f, i) => (
                  <span key={i} className="text-xs bg-muted rounded px-2 py-1 flex items-center gap-1">
                    {f.name}<button type="button" onClick={() => setFotos(x => x.filter((_, j) => j !== i))}><X className="w-3 h-3" /></button>
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="space-y-2">
            <Label>Para quién</Label>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant={todos ? "default" : "outline"} onClick={() => setTodos(true)}>Todos</Button>
              <Button type="button" size="sm" variant={!todos ? "default" : "outline"} onClick={() => setTodos(false)}>Elegir empleados</Button>
            </div>
            {!todos && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {empleados.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay empleados cargados.</p>}
                {empleados.map(e => (
                  <label key={e.id} className="flex items-center gap-2 text-sm rounded-md border p-2 cursor-pointer">
                    <Checkbox checked={!!elegidos[e.id]} onCheckedChange={v => setElegidos(x => ({ ...x, [e.id]: !!v }))} />{e.nombre}
                  </label>
                ))}
              </div>
            )}
          </div>
          <Button onClick={publicar} disabled={enviando} className="w-full h-11">
            <Send className="w-4 h-4 mr-1" />{enviando ? "Publicando..." : "Publicar comunicado"}
          </Button>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Publicados</h2>
        <Button size="icon" variant="outline" onClick={() => setR(x => x + 1)}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      {lista === null && <p className="text-muted-foreground">Cargando...</p>}
      {lista?.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay comunicados.</p>}
      {lista?.map(c => (
        <Card key={c.id}>
          <CardContent className="p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-semibold">{c.titulo}</div>
                <div className="text-xs text-muted-foreground">
                  {fechaHora(c.created_at)}{c.creado_por ? ` · ${c.creado_por}` : ""} · {c.para_todos ? "Para todos" : "Para algunos"}
                </div>
              </div>
              <Button size="icon" variant="ghost" onClick={() => borrar(c.id)} title="Borrar"><Trash2 className="w-4 h-4" /></Button>
            </div>
            <TextoFormateado texto={c.cuerpo} />
            <FotosComunicado fotos={c.fotos} />
            <ListaLecturas lecturas={c.lecturas || []} />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Horarios
type Tramo = { entrada: string; salida: string; sucursal_id: string };
const tramoNuevo = (): Tramo => ({ entrada: "09:00", salida: "13:00", sucursal_id: "" });

function EditorTramos({ tramos, setTramos, locales }: { tramos: Tramo[]; setTramos: (t: Tramo[]) => void; locales: Local[] }) {
  const cambiar = (i: number, campo: keyof Tramo, v: string) => setTramos(tramos.map((t, j) => (j === i ? { ...t, [campo]: v } : t)));
  return (
    <div className="space-y-2">
      {tramos.map((t, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <Input type="time" className="w-28" value={t.entrada} onChange={e => cambiar(i, "entrada", e.target.value)} />
          <span className="text-sm">a</span>
          <Input type="time" className="w-28" value={t.salida} onChange={e => cambiar(i, "salida", e.target.value)} />
          <Select value={t.sucursal_id} onValueChange={v => cambiar(i, "sucursal_id", v)}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Local" /></SelectTrigger>
            <SelectContent>{locales.map(l => <SelectItem key={l.id} value={l.id}>{l.nombre}</SelectItem>)}</SelectContent>
          </Select>
          <Button size="icon" variant="ghost" onClick={() => setTramos(tramos.filter((_, j) => j !== i))} title="Quitar"><X className="w-4 h-4" /></Button>
        </div>
      ))}
    </div>
  );
}

function validarTramos(tramos: Tramo[]) {
  for (const t of tramos) {
    if (!t.entrada || !t.salida) return "Completá entrada y salida";
    if (t.salida <= t.entrada) return "La salida tiene que ser después de la entrada";
    if (!t.sucursal_id) return "Elegí el local de cada horario";
  }
  return null;
}

function Horarios({ empleados, locales }: { empleados: Empleado[]; locales: Local[] }) {
  return (
    <Tabs defaultValue="empleado" className="pt-2">
      <TabsList className="grid w-full grid-cols-3">
        <TabsTrigger value="empleado">Por empleado</TabsTrigger>
        <TabsTrigger value="todos">Semana de todos</TabsTrigger>
        <TabsTrigger value="local">Por local</TabsTrigger>
      </TabsList>
      <TabsContent value="empleado"><HorarioEmpleado empleados={empleados} locales={locales} /></TabsContent>
      <TabsContent value="todos"><SemanaTodos /></TabsContent>
      <TabsContent value="local"><HorarioLocal locales={locales} /></TabsContent>
    </Tabs>
  );
}

function HorarioEmpleado({ empleados, locales }: { empleados: Empleado[]; locales: Local[] }) {
  const [emp, setEmp] = useState("");
  const [habitual, setHabitual] = useState<Tramo[][]>(DIAS.map(() => []));
  const [cambios, setCambios] = useState<any[]>([]);
  const [vista, setVista] = useState<FilaHorario[]>([]);
  const [r, setR] = useState(0);
  // Cambio puntual
  const [fecha, setFecha] = useState("");
  const [franco, setFranco] = useState(false);
  const [tramosCambio, setTramosCambio] = useState<Tramo[]>([tramoNuevo()]);
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);
  const lunes = lunesDe(new Date());

  useEffect(() => {
    if (!emp) return;
    db.rpc("org_habitual", { p_empleado: emp }).then(({ data, error }: any) => {
      if (error) return toast.error(error.message);
      const h: Tramo[][] = DIAS.map(() => []);
      for (const t of data || []) h[t.dia - 1].push({ entrada: t.entrada.slice(0, 5), salida: t.salida.slice(0, 5), sucursal_id: String(t.sucursal_id) });
      setHabitual(h);
    });
    db.rpc("org_cambios", { p_empleado: emp }).then(({ data }: any) => setCambios(data || []));
    db.rpc("org_horarios", { p_desde: iso(lunes), p_hasta: iso(sumarDias(lunes, 13)) })
      .then(({ data }: any) => setVista((data || []).filter((f: FilaHorario) => f.empleado_id === emp)));
  }, [emp, r]);

  const guardarHabitual = async () => {
    const todos = habitual.flat();
    const err = validarTramos(todos);
    if (err) return toast.error(err);
    setGuardando(true);
    const { error } = await db.rpc("org_guardar_habitual", {
      p_empleado: emp,
      p_tramos: habitual.flatMap((d, i) => d.map(t => ({ dia: i + 1, entrada: t.entrada, salida: t.salida, sucursal_id: Number(t.sucursal_id) }))),
    });
    setGuardando(false);
    if (error) return toast.error(error.message);
    toast.success("Horario habitual guardado. Se le avisó al empleado.");
    setR(x => x + 1);
  };

  const guardarCambio = async () => {
    if (!fecha) return toast.error("Elegí la fecha");
    if (!franco) {
      if (tramosCambio.length === 0) return toast.error("Cargá al menos un horario o marcá franco");
      const err = validarTramos(tramosCambio);
      if (err) return toast.error(err);
    }
    setGuardando(true);
    const { error } = await db.rpc("org_guardar_cambio", {
      p_empleado: emp, p_fecha: fecha, p_franco: franco,
      p_tramos: franco ? [] : tramosCambio.map(t => ({ entrada: t.entrada, salida: t.salida, sucursal_id: Number(t.sucursal_id) })),
      p_nota: nota,
    });
    setGuardando(false);
    if (error) return toast.error(error.message);
    toast.success("Cambio guardado. Se le avisó al empleado.");
    setFecha(""); setFranco(false); setTramosCambio([tramoNuevo()]); setNota("");
    setR(x => x + 1);
  };

  const borrarCambio = async (f: string) => {
    if (!confirm(`¿Anular el cambio del ${diaTxt(f)}? Vuelve a valer el horario habitual.`)) return;
    const { error } = await db.rpc("org_borrar_cambio", { p_empleado: emp, p_fecha: f });
    if (error) return toast.error(error.message);
    setR(x => x + 1);
  };

  // Cambios agrupados por fecha
  const cambiosPorFecha = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const c of cambios) { if (!m.has(c.fecha)) m.set(c.fecha, []); m.get(c.fecha)!.push(c); }
    return [...m.entries()];
  }, [cambios]);

  return (
    <div className="space-y-4 pt-2">
      <div className="space-y-1 max-w-sm">
        <Label>Empleado</Label>
        <Select value={emp} onValueChange={setEmp}>
          <SelectTrigger><SelectValue placeholder={empleados.length ? "Elegí un empleado" : "Primero cargá empleados"} /></SelectTrigger>
          <SelectContent>{empleados.map(e => <SelectItem key={e.id} value={e.id}>{e.nombre}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {emp && (
        <>
          <Card>
            <CardHeader><CardTitle className="text-lg">Horario habitual</CardTitle>
              <CardDescription>Lo que hace todas las semanas. Un día sin horarios es franco. Puede haber más de un horario por día (mañana y tarde).</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {DIAS.map((d, i) => (
                <div key={d} className="rounded-md border p-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{d}</span>
                    <div className="flex items-center gap-2">
                      {habitual[i].length === 0 && <span className="text-xs text-muted-foreground">Franco</span>}
                      <Button size="sm" variant="outline"
                        onClick={() => setHabitual(h => h.map((x, j) => (j === i ? [...x, x.length ? { ...tramoNuevo(), entrada: "17:00", salida: "21:00", sucursal_id: x[0].sucursal_id } : tramoNuevo()] : x)))}>
                        <Plus className="w-3 h-3 mr-1" />Horario
                      </Button>
                    </div>
                  </div>
                  {habitual[i].length > 0 && (
                    <EditorTramos tramos={habitual[i]} locales={locales}
                      setTramos={t => setHabitual(h => h.map((x, j) => (j === i ? t : x)))} />
                  )}
                </div>
              ))}
              <Button onClick={guardarHabitual} disabled={guardando} className="w-full">Guardar horario habitual</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-lg">Cambio puntual</CardTitle>
              <CardDescription>Para un día distinto al habitual. Reemplaza el horario habitual de esa fecha.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1">
                  <Label>Fecha</Label>
                  <Input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className="w-44" />
                </div>
                <label className="flex items-center gap-2 text-sm cursor-pointer pb-2">
                  <Checkbox checked={franco} onCheckedChange={v => setFranco(!!v)} />Franco
                </label>
              </div>
              {!franco && (
                <>
                  <EditorTramos tramos={tramosCambio} setTramos={setTramosCambio} locales={locales} />
                  <Button size="sm" variant="outline" onClick={() => setTramosCambio(t => [...t, tramoNuevo()])}><Plus className="w-3 h-3 mr-1" />Otro horario ese día</Button>
                </>
              )}
              <div className="space-y-1">
                <Label>Nota (opcional)</Label>
                <Input value={nota} onChange={e => setNota(e.target.value)} placeholder="Por ejemplo: cubre a Juan" />
              </div>
              <Button onClick={guardarCambio} disabled={guardando} className="w-full">Guardar cambio</Button>

              {cambiosPorFecha.length > 0 && (
                <div className="rounded-md border divide-y text-sm">
                  {cambiosPorFecha.map(([f, filas]) => (
                    <div key={f} className="flex items-start justify-between gap-2 px-3 py-2">
                      <div>
                        <div className="font-medium">{diaTxt(f)}</div>
                        {filas.map((c: any, i: number) => (
                          <div key={i}>{c.franco ? "Franco" : `${hora(c.entrada)} a ${hora(c.salida)} hs · ${c.sucursal || ""}`}</div>
                        ))}
                        {filas[0].nota && <div className="text-xs italic">{filas[0].nota}</div>}
                      </div>
                      <Button size="icon" variant="ghost" onClick={() => borrarCambio(f)} title="Anular cambio"><Trash2 className="w-4 h-4" /></Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-lg">Así lo ve el empleado</CardTitle></CardHeader>
            <CardContent><HorarioSemanas filas={vista} lunes={lunes} /></CardContent>
          </Card>
        </>
      )}
      {/* Cómo va quedando la semana de todos (se actualiza al guardar) */}
      <SemanaTodos resaltar={emp} recarga={r} />
    </div>
  );
}

// Grilla semanal: un renglón por empleado y una columna por día
const COLORES_LOCAL = [
  "bg-sky-100 text-sky-900 border-sky-300", "bg-amber-100 text-amber-900 border-amber-300",
  "bg-emerald-100 text-emerald-900 border-emerald-300", "bg-rose-100 text-rose-900 border-rose-300",
  "bg-violet-100 text-violet-900 border-violet-300", "bg-lime-100 text-lime-900 border-lime-300",
  "bg-orange-100 text-orange-900 border-orange-300",
];
function SemanaTodos({ resaltar, recarga = 0 }: { resaltar?: string; recarga?: number }) {
  const [lunes, setLunes] = useState(() => lunesDe(new Date()));
  const [filas, setFilas] = useState<FilaHorario[] | null>(null);
  useEffect(() => {
    db.rpc("org_horarios", { p_desde: iso(lunes), p_hasta: iso(sumarDias(lunes, 6)) })
      .then(({ data, error }: any) => { if (error) toast.error(error.message); setFilas(data || []); });
  }, [lunes, recarga]);
  const fechas = Array.from({ length: 7 }, (_, i) => iso(sumarDias(lunes, i)));
  const hoy = iso(new Date());
  const empleados = [...new Map((filas || []).map(f => [f.empleado_id, f.empleado])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const localesUsados = [...new Map((filas || []).filter(f => f.sucursal_id).map(f => [String(f.sucursal_id), f.sucursal || ""])).entries()];
  const color = (id: any) => COLORES_LOCAL[Math.max(0, localesUsados.findIndex(([x]) => x === String(id))) % COLORES_LOCAL.length];
  const celda = (emp: string, f: string) => (filas || []).filter(x => x.empleado_id === emp && x.fecha === f);
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-lg">Semana de todos</CardTitle>
          <div className="flex items-center gap-1">
            <Button size="icon" variant="outline" onClick={() => setLunes(l => sumarDias(l, -7))}><ChevronLeft className="w-4 h-4" /></Button>
            <span className="text-sm px-2">Semana del {diaTxt(iso(lunes)).split(" ")[1]}</span>
            <Button size="icon" variant="outline" onClick={() => setLunes(l => sumarDias(l, 7))}><ChevronRight className="w-4 h-4" /></Button>
          </div>
        </div>
        {localesUsados.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {localesUsados.map(([id, nombre]) => <span key={id} className={`text-xs border rounded px-1.5 py-0.5 ${color(id)}`}>{nombre}</span>)}
            <span className="text-xs text-muted-foreground ml-1">· con borde punteado: cambio puntual</span>
          </div>
        )}
      </CardHeader>
      <CardContent>
        {filas === null ? <p className="text-sm text-muted-foreground">Cargando...</p>
          : empleados.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no hay empleados cargados.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[760px]">
              <thead>
                <tr>
                  <th className="sticky left-0 bg-card border px-2 py-1 text-left">Empleado</th>
                  {fechas.map(f => <th key={f} className={`border px-1 py-1 ${f === hoy ? "bg-primary/10" : ""}`}>{diaTxt(f)}</th>)}
                </tr>
              </thead>
              <tbody>
                {empleados.map(([id, nombre]) => (
                  <tr key={id} className={id === resaltar ? "bg-primary/5" : ""}>
                    <td className={`sticky left-0 bg-card border px-2 py-1 font-medium whitespace-nowrap ${id === resaltar ? "text-primary" : ""}`}>{nombre}</td>
                    {fechas.map(f => {
                      const ts = celda(id, f);
                      const franco = ts.length === 0 || ts.every(t => t.franco);
                      return (
                        <td key={f} className={`border p-1 align-top ${f === hoy ? "bg-primary/5" : ""}`}>
                          {franco ? <span className={`text-muted-foreground ${ts.some(t => t.cambio) ? "border border-dashed rounded px-1" : ""}`}>Franco</span>
                            : ts.filter(t => !t.franco).map((t, i) => (
                              <div key={i} className={`border rounded px-1 mb-0.5 ${color(t.sucursal_id)} ${t.cambio ? "border-dashed border-2" : ""}`}
                                title={t.nota || undefined}>
                                {hora(t.entrada)}–{hora(t.salida)} <span className="opacity-80">{t.sucursal}</span>
                              </div>
                            ))}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function HorarioLocal({ locales }: { locales: Local[] }) {
  const [local, setLocal] = useState("");
  const [lunes, setLunes] = useState(() => lunesDe(new Date()));
  const [filas, setFilas] = useState<FilaHorario[]>([]);
  useEffect(() => {
    db.rpc("org_horarios", { p_desde: iso(lunes), p_hasta: iso(sumarDias(lunes, 6)) })
      .then(({ data, error }: any) => { if (error) toast.error(error.message); setFilas(data || []); });
  }, [lunes]);
  const dias = porFecha(filas.filter(f => !f.franco && String(f.sucursal_id) === local));
  const fechas = Array.from({ length: 7 }, (_, i) => iso(sumarDias(lunes, i)));
  const hoy = iso(new Date());

  return (
    <div className="space-y-3 pt-2">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label>Local</Label>
          <Select value={local} onValueChange={setLocal}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Elegí el local" /></SelectTrigger>
            <SelectContent>{locales.map(l => <SelectItem key={l.id} value={l.id}>{l.nombre}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-1">
          <Button size="icon" variant="outline" onClick={() => setLunes(l => sumarDias(l, -7))}><ChevronLeft className="w-4 h-4" /></Button>
          <span className="text-sm px-2">Semana del {diaTxt(iso(lunes)).split(" ")[1]}</span>
          <Button size="icon" variant="outline" onClick={() => setLunes(l => sumarDias(l, 7))}><ChevronRight className="w-4 h-4" /></Button>
        </div>
      </div>
      {!local ? <p className="text-sm text-muted-foreground">Elegí un local para ver quién trabaja cada día.</p> : (
        <div className="rounded-md border divide-y">
          {fechas.map(f => {
            const gente = dias.get(f) || [];
            return (
              <div key={f} className={`flex flex-wrap gap-x-3 gap-y-1 px-3 py-2 text-sm ${f === hoy ? "bg-primary/10" : ""}`}>
                <span className="w-28 font-medium">{diaTxt(f)}</span>
                <span className="flex-1 space-y-0.5">
                  {gente.length === 0
                    ? <span className="text-destructive font-medium">Sin personal asignado</span>
                    : gente.map((g, i) => (
                      <div key={i}>{hora(g.entrada)} a {hora(g.salida)} hs · <b>{g.empleado}</b>{g.cambio && <span className="text-xs text-muted-foreground"> (cambio)</span>}</div>
                    ))}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Documentos
function Documentos() {
  const [cartel, setCartel] = useState<string | null>(null);
  useEffect(() => {
    db.rpc("org_cartel").then(({ data }: any) => setCartel((data || [])[0]?.valor ?? ""));
  }, []);
  const guardarCartel = async () => {
    if (!confirm(cartel?.trim() ? "¿Guardar el cartel? A los empleados les llega un aviso." : "¿Sacar el cartel?")) return;
    const { error } = await db.rpc("org_cartel_guardar", { p_texto: cartel || "" });
    if (error) return toast.error(error.message);
    toast.success(cartel?.trim() ? "Cartel guardado" : "Cartel sacado");
  };
  const visible = async (clave: string, v: boolean) => {
    if (!confirm(v ? "¿Mostrar este documento a los empleados? Van a tener que leerlo y confirmar." : "¿Ocultar este documento a los empleados? No lo van a ver hasta que lo vuelvas a mostrar.")) return;
    const { error } = await db.rpc("org_documento_visible", { p_clave: clave, p_visible: v });
    if (error) return toast.error(error.message);
    setR(x => x + 1);
  };
  const [docs, setDocs] = useState<any[] | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [ver, setVer] = useState<Record<string, boolean>>({});
  const [r, setR] = useState(0);
  useEffect(() => {
    db.rpc("org_documentos_admin").then(({ data, error }: any) => { if (error) toast.error(error.message); setDocs(data || []); });
  }, [r]);

  const guardar = async (clave: string) => {
    if (!confirm("Al guardar, todos los empleados van a tener que volver a leerlo completo y confirmar. ¿Guardar?")) return;
    const { error } = await db.rpc("org_guardar_documento", { p_clave: clave, p_contenido: texto });
    if (error) return toast.error(error.message);
    toast.success("Guardado: se les avisó a los empleados");
    setEditando(null); setR(x => x + 1);
  };

  if (docs === null) return <p className="text-muted-foreground pt-2">Cargando...</p>;
  return (
    <div className="space-y-4 pt-2">
      <Card className="border-warning">
        <CardHeader className="pb-2"><CardTitle className="text-lg">Cartel para los empleados</CardTitle>
          <CardDescription>Se ve arriba de todo en la sección de los empleados. Dejalo vacío para sacarlo.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <Textarea rows={2} value={cartel ?? ""} onChange={e => setCartel(e.target.value)} placeholder="Ej: Cuando realicen cambios de obra social, informar de inmediato." />
          <Button size="sm" onClick={guardarCartel} disabled={cartel === null}>Guardar cartel</Button>
        </CardContent>
      </Card>
      {docs.map(d => (
        <Card key={d.clave}>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex flex-wrap items-center gap-2">{d.titulo}
              {d.visible === false && <Badge variant="outline" className="border-destructive text-destructive">Oculto para los empleados</Badge>}</CardTitle>
            <CardDescription>Versión {d.version} · actualizado el {fechaHora(d.actualizado_at)}{d.actualizado_por ? ` por ${d.actualizado_por}` : ""}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <ListaLecturas lecturas={d.lecturas || []} />
            {editando === d.clave ? (
              <div className="space-y-2">
                <Textarea rows={20} value={texto} onChange={e => setTexto(e.target.value)} className="font-mono text-xs" />
                <p className="text-xs text-muted-foreground">
                  Formato: "## " al principio para un título · "- " para una lista · **negrita** · "&gt; " para destacar.
                </p>
                <div className="flex gap-2">
                  <Button onClick={() => guardar(d.clave)}>Guardar nueva versión</Button>
                  <Button variant="outline" onClick={() => setEditando(null)}>Cancelar</Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setVer(v => ({ ...v, [d.clave]: !v[d.clave] }))}>{ver[d.clave] ? "Ocultar texto" : "Ver texto"}</Button>
                <Button size="sm" variant="outline" onClick={() => { setEditando(d.clave); setTexto(d.contenido); }}>Editar</Button>
                <Button size="sm" variant={d.visible === false ? "default" : "outline"} onClick={() => visible(d.clave, d.visible === false)}>
                  {d.visible === false ? "Mostrar a los empleados" : "Ocultar a los empleados"}</Button>
              </div>
            )}
            {ver[d.clave] && editando !== d.clave && <div className="rounded-md border p-3"><TextoFormateado texto={d.contenido} /></div>}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Empleados
async function llamarAdmin(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("empleados-admin", { body });
  if (error) {
    let msg = error.message;
    try { const j = await (error as any).context?.json(); if (j?.error) msg = j.error; } catch { /* sin detalle */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

const CLAVE_INICIAL = "123456";
function mensajeAcceso(nombre: string) {
  return `Hola ${nombre.split(" ")[0]}! Ya tenés tu acceso a Organización institucional de MyPhone.\n\n` +
    `1. Entrá a hub.myphone.com.ar\n2. Tocá *Empleados*\n3. Escribí las primeras 3 letras de tu nombre y elegí *${nombre}*\n` +
    `4. La primera vez entrás con la clave *${CLAVE_INICIAL}* y elegís tu propia clave.\n\n` +
    `Si es tu celular, tildá "Es mi celular" y después tocá "Activar avisos" para recibir los comunicados.`;
}
function mensajeBlanqueo(nombre: string) {
  return `Hola ${nombre.split(" ")[0]}! Te blanqueé la clave de Organización institucional (hub.myphone.com.ar → Empleados).\n\n` +
    `Entrá con la clave *${CLAVE_INICIAL}* y elegí una nueva.`;
}

function Empleados({ empleados, recargar }: { empleados: Empleado[]; recargar: () => void }) {
  const [nombre, setNombre] = useState("");
  const [creando, setCreando] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [fila, setFila] = useState<{ id: string; valor: string } | null>(null);

  const crear = async () => {
    const n = nombre.trim().replace(/\s+/g, " ");
    if (n.split(" ").length < 2) return toast.error("Escribí nombre y apellido");
    setCreando(true);
    try {
      await llamarAdmin({ accion: "crear", nombre: n });
      toast.success("Empleado creado");
      setMensaje(mensajeAcceso(n));
      setNombre("");
      recargar();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setCreando(false);
    }
  };

  const guardarFila = async (e: Empleado) => {
    if (!fila) return;
    try {
      await llamarAdmin({ accion: "editar", id: e.id, nombre: fila.valor });
      toast.success("Nombre actualizado");
      setFila(null);
      recargar();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const blanquear = async (e: Empleado) => {
    if (!confirm(`¿Blanquear la clave de ${e.nombre}? Va a entrar con ${CLAVE_INICIAL} y elegir una nueva.`)) return;
    try {
      await llamarAdmin({ accion: "blanquear", id: e.id });
      toast.success("Clave blanqueada");
      setMensaje(mensajeBlanqueo(e.nombre));
      recargar();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const bajaAlta = async (e: Empleado) => {
    const accion = e.activo ? "baja" : "alta";
    if (!confirm(e.activo
      ? `¿Dar de baja a ${e.nombre}? No va a poder entrar más. Su historial queda guardado.`
      : `¿Reactivar a ${e.nombre}?`)) return;
    try {
      await llamarAdmin({ accion, id: e.id });
      toast.success(e.activo ? "Dado de baja" : "Reactivado");
      recargar();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const copiar = async () => {
    if (!mensaje) return;
    try { await navigator.clipboard.writeText(mensaje); toast.success("Mensaje copiado"); } catch { toast.error("No se pudo copiar"); }
  };

  return (
    <div className="space-y-4 pt-2">
      <Card>
        <CardHeader><CardTitle className="text-lg">Nuevo empleado</CardTitle>
          <CardDescription>Entra con su nombre, sin mail. La primera vez usa la clave {CLAVE_INICIAL} y elige la suya.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <Label>Nombre y apellido</Label>
            <Input value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Juan Pérez" />
          </div>
          <Button onClick={crear} disabled={creando} className="w-full"><UserPlus className="w-4 h-4 mr-1" />{creando ? "Creando..." : "Crear empleado"}</Button>
        </CardContent>
      </Card>

      {mensaje && (
        <Card className="border-success">
          <CardHeader className="pb-2"><CardTitle className="text-base">Mensaje para mandarle</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <pre className="whitespace-pre-wrap text-sm bg-muted rounded-md p-3 font-sans">{mensaje}</pre>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={copiar}><Copy className="w-4 h-4 mr-1" />Copiar</Button>
              <Button size="sm" variant="outline" asChild>
                <a href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noreferrer">Mandar por WhatsApp</a>
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setMensaje(null)}>Cerrar</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <h2 className="text-lg font-semibold">Empleados</h2>
      {empleados.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay empleados cargados.</p>}
      {empleados.map(e => (
        <Card key={e.id} className={e.activo ? "" : "opacity-60"}>
          <CardContent className="p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{e.nombre}</span>
              {e.activo
                ? <Badge className="bg-success text-success-foreground">Activo</Badge>
                : <Badge variant="outline">Dado de baja {e.baja_at ? fechaHora(e.baja_at).split(",")[0] : ""}</Badge>}
              {e.activo && e.debe_cambiar_clave && <Badge variant="outline">Todavía con clave {CLAVE_INICIAL}</Badge>}
              <span className="text-xs text-muted-foreground">Alta: {fechaHora(e.created_at).split(",")[0]}</span>
            </div>
            {fila?.id === e.id ? (
              <div className="flex flex-wrap gap-2">
                <Input className="max-w-xs" autoFocus value={fila.valor} onChange={ev => setFila({ ...fila, valor: ev.target.value })}
                  placeholder="Nombre y apellido" />
                <Button onClick={() => guardarFila(e)}>Guardar</Button>
                <Button variant="ghost" onClick={() => setFila(null)}>Cancelar</Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {e.activo && <Button size="sm" variant="outline" onClick={() => blanquear(e)}>Blanquear clave</Button>}
                {e.activo && <Button size="sm" variant="outline" onClick={() => setFila({ id: e.id, valor: e.nombre })}>Editar nombre</Button>}
                <Button size="sm" variant={e.activo ? "destructive" : "outline"} onClick={() => bajaAlta(e)}>{e.activo ? "Dar de baja" : "Reactivar"}</Button>
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
