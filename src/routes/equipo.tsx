import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabaseEmpleado, recordarSesionEmpleado, sesionRecordada } from "@/integrations/supabase/empleado";
import { activarPushEmpleado, desactivarPushEmpleado, estadoPushEmpleado, type EstadoPush } from "@/lib/push";
import { lunesDe, iso, sumarDias, fechaHora, type FilaHorario } from "@/lib/organizacion";
import { TextoFormateado } from "@/components/TextoFormateado";
import { FotosComunicado } from "@/components/FotosComunicado";
import { HorarioSemanas } from "@/components/HorarioSemanas";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { ArrowLeft, Bell, BellOff, BellRing, CheckCircle2, KeyRound, LogOut, Users } from "lucide-react";

export const Route = createFileRoute("/equipo")({
  ssr: false,
  component: EquipoPage,
});

const MINUTOS_INACTIVIDAD = 10;
type Yo = { tipo: "empleado"; id: string; nombre: string; debe_cambiar_clave?: boolean };

function EquipoPage() {
  const db = supabaseEmpleado() as any;
  const [sesion, setSesion] = useState<Session | null | undefined>(undefined);
  const [yo, setYo] = useState<Yo | null>(null);

  useEffect(() => {
    db.auth.getSession().then(({ data }: any) => setSesion(data.session));
    const { data: sub } = db.auth.onAuthStateChange((_e: any, s: Session | null) => setSesion(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!sesion) { setYo(null); return; }
    db.rpc("org_yo").then(async ({ data }: any) => {
      if (data?.tipo === "empleado") setYo(data);
      else {
        await db.auth.signOut();
        toast.error("Tu usuario no está habilitado. Consultá con un administrador.");
      }
    });
  }, [sesion?.user?.id]);

  const salir = useCallback(async () => {
    if (yo) await desactivarPushEmpleado(db, yo.id).catch(() => {});
    await db.auth.signOut();
    setYo(null);
  }, [yo]);

  // En una compu compartida, la sesión se cierra sola después de un rato sin uso
  useEffect(() => {
    if (!yo || sesionRecordada()) return;
    let t: ReturnType<typeof setTimeout>;
    const reiniciar = () => {
      clearTimeout(t);
      t = setTimeout(() => { salir(); toast("Se cerró tu sesión por inactividad"); }, MINUTOS_INACTIVIDAD * 60000);
    };
    const eventos = ["pointerdown", "keydown", "scroll", "touchstart"];
    eventos.forEach(e => window.addEventListener(e, reiniciar, true));
    reiniciar();
    return () => { clearTimeout(t); eventos.forEach(e => window.removeEventListener(e, reiniciar, true)); };
  }, [yo, salir]);

  if (sesion === undefined || (sesion && !yo)) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Cargando...</div>;
  }
  if (!sesion || !yo) return <IngresoEmpleado />;
  if (yo.debe_cambiar_clave) return <CambiarClave yo={yo} salir={salir} obligatoria onListo={() => setYo({ ...yo, debe_cambiar_clave: false })} />;
  return <SeccionEmpleado yo={yo} salir={salir} />;
}

// ---------------------------------------------------------------- Ingreso
function IngresoEmpleado() {
  const db = supabaseEmpleado() as any;
  const [texto, setTexto] = useState("");
  const [opciones, setOpciones] = useState<{ nombre: string; login_email: string }[]>([]);
  const [elegido, setElegido] = useState<{ nombre: string; login_email: string } | null>(null);
  const [clave, setClave] = useState("");
  const [esMio, setEsMio] = useState(false);
  const [entrando, setEntrando] = useState(false);

  useEffect(() => {
    const t = texto.trim();
    if (t.length < 3) { setOpciones([]); return; }
    const h = setTimeout(() => {
      db.rpc("empleados_buscar", { p_texto: t }).then(({ data }: any) => setOpciones(data || []));
    }, 250);
    return () => clearTimeout(h);
  }, [texto]);

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!elegido) return;
    setEntrando(true);
    recordarSesionEmpleado(esMio);
    const { error } = await db.auth.signInWithPassword({ email: elegido.login_email, password: clave });
    setEntrando(false);
    if (error) {
      setClave("");
      return toast.error(/invalid/i.test(error.message) ? "Clave incorrecta" : error.message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-primary to-accent">
      <Card className="w-full max-w-md shadow-2xl">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto bg-primary text-primary-foreground rounded-2xl w-14 h-14 flex items-center justify-center">
            <Users className="w-7 h-7" />
          </div>
          <CardTitle className="text-2xl">Empleados</CardTitle>
          <CardDescription>Organización institucional · MyPhone</CardDescription>
        </CardHeader>
        <CardContent>
          {!elegido ? (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label>Escribí las primeras 3 letras de tu nombre</Label>
                <Input autoFocus value={texto} onChange={e => setTexto(e.target.value)} placeholder="Por ejemplo: jua" />
              </div>
              {texto.trim().length >= 3 && opciones.length === 0 && (
                <p className="text-sm text-muted-foreground">No aparece ningún nombre. Revisá cómo lo escribiste.</p>
              )}
              <div className="space-y-2">
                {opciones.map(o => (
                  <Button key={o.login_email} variant="outline" className="w-full h-11 justify-start text-base"
                    onClick={() => { setElegido(o); setClave(""); }}>
                    {o.nombre}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <form onSubmit={entrar} className="space-y-4">
              <div className="flex items-center justify-between gap-2 rounded-md bg-muted px-3 py-2">
                <span className="font-semibold">{elegido.nombre}</span>
                <Button type="button" size="sm" variant="ghost" onClick={() => setElegido(null)}>Cambiar</Button>
              </div>
              <div className="space-y-2">
                <Label>Tu clave</Label>
                <Input type="password" autoFocus required value={clave} onChange={e => setClave(e.target.value)} />
              </div>
              <label className="flex items-start gap-2 text-sm cursor-pointer">
                <Checkbox checked={esMio} onCheckedChange={v => setEsMio(!!v)} className="mt-0.5" />
                <span>Es mi celular: mantener la sesión abierta y poder recibir avisos.
                  <span className="block text-xs text-muted-foreground">No lo tildes en la compu del local.</span></span>
              </label>
              <Button type="submit" className="w-full h-11 text-base" disabled={entrando}>
                {entrando ? "Ingresando..." : "Ingresar"}
              </Button>
            </form>
          )}
          <Link to="/auth" className="mt-4 flex items-center justify-center gap-1 text-sm text-muted-foreground">
            <ArrowLeft className="w-4 h-4" /> Volver al Hub
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- Cambiar clave
const CLAVE_INICIAL = "123456";
function CambiarClave({ yo, salir, obligatoria, onListo }: { yo: Yo; salir: () => void; obligatoria?: boolean; onListo: () => void }) {
  const db = supabaseEmpleado() as any;
  const [c1, setC1] = useState("");
  const [c2, setC2] = useState("");
  const [g, setG] = useState(false);
  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (c1.length < 6) return toast.error("La clave tiene que tener al menos 6 caracteres");
    if (c1 === CLAVE_INICIAL) return toast.error("Elegí una clave distinta de " + CLAVE_INICIAL);
    if (c1 !== c2) return toast.error("Las dos claves no coinciden");
    setG(true);
    const { error } = await db.auth.updateUser({ password: c1 });
    if (error) { setG(false); return toast.error(/different|same/i.test(error.message) ? "La clave nueva tiene que ser distinta de la anterior" : error.message); }
    await db.rpc("org_clave_cambiada");
    setG(false);
    toast.success("Listo, ya tenés tu clave nueva");
    onListo();
  };
  const form = (
    <form onSubmit={guardar} className="space-y-3">
      <div className="space-y-1"><Label>Clave nueva (mínimo 6 caracteres)</Label><Input type="password" autoFocus value={c1} onChange={e => setC1(e.target.value)} /></div>
      <div className="space-y-1"><Label>Repetí la clave nueva</Label><Input type="password" value={c2} onChange={e => setC2(e.target.value)} /></div>
      <Button type="submit" className="w-full h-11 text-base" disabled={g}>{g ? "Guardando..." : "Guardar clave"}</Button>
    </form>
  );
  if (!obligatoria) return form;
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-primary to-accent">
      <Card className="w-full max-w-md shadow-2xl">
        <CardHeader className="text-center space-y-1">
          <CardTitle className="text-xl">Hola, {yo.nombre.split(" ")[0]}</CardTitle>
          <CardDescription>Antes de seguir, elegí tu propia clave. Es personal: no se la pases a nadie.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {form}
          <Button variant="ghost" className="w-full" onClick={salir}>Salir</Button>
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- Sección
type Pendiente = { tipo: "documento" | "comunicado"; ref: string; version: number; titulo: string; contenido: string; fotos: string[]; fecha: string; autor: string | null };

function SeccionEmpleado({ yo, salir }: { yo: Yo; salir: () => void }) {
  const db = supabaseEmpleado() as any;
  const [pendientes, setPendientes] = useState<Pendiente[] | null>(null);
  const [verClave, setVerClave] = useState(false);
  const [info, setInfo] = useState<{ documentos: string[]; cartel: string }>({ documentos: ["reglamento", "protocolo"], cartel: "" });
  useEffect(() => {
    db.rpc("org_info").then(({ data, error }: any) => { if (!error && data) setInfo(data); });
  }, []);
  const docs = info.documentos || [];
  const tokenEmpleado = useCallback(async () => (await db.auth.getSession()).data.session?.access_token || "", []);

  const cargarPendientes = useCallback(() => {
    db.rpc("org_pendientes").then(({ data, error }: any) => {
      if (error) return toast.error(error.message);
      setPendientes(data || []);
    });
  }, []);
  useEffect(() => { cargarPendientes(); }, [cargarPendientes]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="bg-primary text-primary-foreground shadow-md sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img src="/logom_png.png" alt="MyPhone" className="w-8 h-8 rounded-full" />
            <span className="font-semibold text-sm truncate">Hola, {yo.nombre.split(" ")[0]}</span>
          </div>
          <div className="flex items-center gap-1">
            {sesionRecordada() && <CampanitaEmpleado yo={yo} />}
            <Button size="sm" variant="ghost" onClick={() => setVerClave(v => !v)} className="text-primary-foreground hover:bg-white/10" title="Cambiar mi clave">
              <KeyRound className="w-4 h-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={salir} className="text-primary-foreground hover:bg-white/10">
              <LogOut className="w-4 h-4 mr-1" />Salir
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto p-4 space-y-4">
        <h1 className="text-xl font-bold">Organización institucional</h1>
        {info.cartel?.trim() && (
          <div className="rounded-lg border-2 border-warning bg-warning/15 px-4 py-3 font-semibold">
            ⚠️ {info.cartel}
          </div>
        )}
        {verClave && (
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Cambiar mi clave</CardTitle></CardHeader>
            <CardContent><CambiarClave yo={yo} salir={salir} onListo={() => setVerClave(false)} /></CardContent>
          </Card>
        )}
        {pendientes === null ? (
          <p className="text-muted-foreground">Cargando...</p>
        ) : pendientes.length > 0 ? (
          <LecturaObligatoria key={`${pendientes[0].tipo}-${pendientes[0].ref}-${pendientes[0].version}`}
            item={pendientes[0]} restantes={pendientes.length} obtenerToken={tokenEmpleado} onConfirmado={cargarPendientes} />
        ) : (
          <Tabs defaultValue="comunicados">
            <TabsList className={`grid w-full h-auto gap-1 grid-cols-2 ${docs.length === 2 ? "sm:grid-cols-4" : docs.length === 1 ? "sm:grid-cols-3" : ""}`}>
              <TabsTrigger value="comunicados">Comunicados</TabsTrigger>
              <TabsTrigger value="horarios">Mis horarios</TabsTrigger>
              {docs.includes("reglamento") && <TabsTrigger value="reglamento">Reglamento</TabsTrigger>}
              {docs.includes("protocolo") && <TabsTrigger value="protocolo">Protocolo</TabsTrigger>}
            </TabsList>
            <TabsContent value="comunicados"><MisComunicados obtenerToken={tokenEmpleado} /></TabsContent>
            <TabsContent value="horarios"><MisHorarios /></TabsContent>
            {docs.includes("reglamento") && <TabsContent value="reglamento"><Documento clave="reglamento" /></TabsContent>}
            {docs.includes("protocolo") && <TabsContent value="protocolo"><Documento clave="protocolo" /></TabsContent>}
          </Tabs>
        )}
      </main>
    </div>
  );
}

// Hay que leer hasta el final para poder confirmar
function LecturaObligatoria({ item, restantes, obtenerToken, onConfirmado }: {
  item: Pendiente; restantes: number; obtenerToken: () => Promise<string>; onConfirmado: () => void;
}) {
  const db = supabaseEmpleado() as any;
  const caja = useRef<HTMLDivElement>(null);
  const final = useRef<HTMLDivElement>(null);
  const [llego, setLlego] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!caja.current || !final.current) return;
    const obs = new IntersectionObserver(e => { if (e[0].isIntersecting) setLlego(true); }, { root: caja.current, threshold: 1 });
    obs.observe(final.current);
    return () => obs.disconnect();
  }, []);

  const confirmar = async () => {
    setEnviando(true);
    const { error } = await db.rpc("org_confirmar_lectura", { p_tipo: item.tipo, p_ref: item.ref, p_version: item.version });
    setEnviando(false);
    if (error) return toast.error(error.message);
    toast.success("Lectura confirmada");
    window.scrollTo({ top: 0 });
    onConfirmado();
  };

  const esDoc = item.tipo === "documento";
  return (
    <Card className="border-primary">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{esDoc ? (item.version > 1 ? "Documento actualizado" : "Documento") : "Comunicado"}</Badge>
          <span className="text-xs text-muted-foreground">
            {restantes > 1 ? `Tenés ${restantes} lecturas pendientes` : "Última lectura pendiente"}
          </span>
        </div>
        <CardTitle className="text-lg">{item.titulo}</CardTitle>
        <CardDescription>
          Leelo completo: para seguir tenés que confirmar que lo leíste.
          {!esDoc && ` · ${fechaHora(item.fecha)}${item.autor ? ` · ${item.autor}` : ""}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div ref={caja} className="max-h-[60vh] overflow-y-auto rounded-md border p-3 bg-card space-y-3">
          <TextoFormateado texto={item.contenido} />
          {!esDoc && <FotosComunicado fotos={item.fotos} obtenerToken={obtenerToken} />}
          <div ref={final} className="h-2" />
        </div>
        {!llego && <p className="text-xs text-center text-muted-foreground">Bajá hasta el final del texto para poder confirmar.</p>}
        <Button className="w-full h-11 text-base" disabled={!llego || enviando} onClick={confirmar}>
          <CheckCircle2 className="w-4 h-4 mr-1" />{enviando ? "Guardando..." : "Leí y estoy notificado/a"}
        </Button>
      </CardContent>
    </Card>
  );
}

function MisComunicados({ obtenerToken }: { obtenerToken: () => Promise<string> }) {
  const db = supabaseEmpleado() as any;
  const [lista, setLista] = useState<any[] | null>(null);
  useEffect(() => {
    db.rpc("org_mis_comunicados").then(({ data, error }: any) => { if (error) toast.error(error.message); setLista(data || []); });
  }, []);
  if (lista === null) return <p className="text-muted-foreground py-4">Cargando...</p>;
  if (lista.length === 0) return <p className="text-muted-foreground py-4">Todavía no hay comunicados.</p>;
  return (
    <div className="space-y-3 pt-2">
      {lista.map(c => (
        <Card key={c.id}>
          <CardContent className="p-4 space-y-2">
            <div className="font-semibold">{c.titulo}</div>
            <div className="text-xs text-muted-foreground">{fechaHora(c.created_at)}{c.creado_por ? ` · ${c.creado_por}` : ""}</div>
            <TextoFormateado texto={c.cuerpo} />
            <FotosComunicado fotos={c.fotos} obtenerToken={obtenerToken} />
            {c.leido_at && <div className="text-xs text-success flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Leído el {fechaHora(c.leido_at)}</div>}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function MisHorarios() {
  const db = supabaseEmpleado() as any;
  const [filas, setFilas] = useState<FilaHorario[] | null>(null);
  const lunes = lunesDe(new Date());
  useEffect(() => {
    db.rpc("org_horarios", { p_desde: iso(lunes), p_hasta: iso(sumarDias(lunes, 13)) })
      .then(({ data, error }: any) => { if (error) toast.error(error.message); setFilas(data || []); });
  }, []);
  if (filas === null) return <p className="text-muted-foreground py-4">Cargando...</p>;
  return <div className="pt-2"><HorarioSemanas filas={filas} lunes={lunes} /></div>;
}

function Documento({ clave }: { clave: string }) {
  const db = supabaseEmpleado() as any;
  const [doc, setDoc] = useState<any>(null);
  useEffect(() => {
    db.rpc("org_documento", { p_clave: clave }).then(({ data, error }: any) => {
      if (error) toast.error(error.message);
      setDoc((data || [])[0] || null);
    });
  }, [clave]);
  if (!doc) return <p className="text-muted-foreground py-4">Cargando...</p>;
  return (
    <Card className="mt-2">
      <CardContent className="p-4 space-y-3">
        <div className="text-xs text-muted-foreground">
          Versión {doc.version} · actualizado el {fechaHora(doc.actualizado_at)}
          {doc.leido_at && <> · leído y notificado el {fechaHora(doc.leido_at)}</>}
        </div>
        <TextoFormateado texto={doc.contenido} />
      </CardContent>
    </Card>
  );
}

function CampanitaEmpleado({ yo }: { yo: Yo }) {
  const db = supabaseEmpleado() as any;
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  useEffect(() => { estadoPushEmpleado(yo.id).then(setEstado).catch(() => setEstado("no_soportado")); }, [yo.id]);
  const tocar = async () => {
    if (estado === "activo") return toast.success("Los avisos ya están activos en este celular");
    if (estado === "no_soportado") return toast.error("Este navegador no permite avisos. En iPhone: agregá el Hub a la pantalla de inicio y abrilo desde ese ícono.");
    if (estado === "bloqueado") return toast.error("Los avisos están bloqueados: tocá el candado al lado de la dirección y permití las notificaciones.");
    try {
      const e = await activarPushEmpleado(db, yo.id);
      setEstado(e);
      if (e === "activo") toast.success("Listo: te van a llegar los avisos a este celular");
    } catch (err: any) {
      toast.error(`No se pudieron activar: ${err?.message || err}`);
    }
  };
  if (estado === null) return null;
  const Icono = estado === "activo" ? BellRing : estado === "inactivo" ? Bell : BellOff;
  return (
    <Button size="sm" variant="ghost" onClick={tocar}
      className={`text-primary-foreground hover:bg-white/10 ${estado === "inactivo" ? "animate-pulse" : ""}`}>
      <Icono className="w-4 h-4" />
      {estado === "inactivo" && <span className="ml-1 text-xs">Activar avisos</span>}
    </Button>
  );
}
