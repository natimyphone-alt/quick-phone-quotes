import { Badge } from "@/components/ui/badge";
import { diaTxt, iso, porFecha, tramoTxt, type FilaHorario } from "@/lib/organizacion";

// Horario de un empleado día por día, separado por semana
export function HorarioSemanas({ filas, lunes }: { filas: FilaHorario[]; lunes: Date }) {
  const dias = porFecha(filas);
  const hoy = iso(new Date());
  const corte = iso(new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + 7));
  const semana = (titulo: string, fechas: string[]) => (
    <div className="space-y-1">
      <h3 className="font-semibold text-sm text-muted-foreground uppercase">{titulo}</h3>
      <div className="rounded-md border divide-y">
        {fechas.map(f => {
          const tramos = dias.get(f) || [];
          const franco = tramos.every(t => t.franco);
          const cambio = tramos.some(t => t.cambio);
          const nota = tramos.find(t => t.nota)?.nota;
          return (
            <div key={f} className={`flex flex-wrap items-start gap-x-3 gap-y-1 px-3 py-2 text-sm ${f === hoy ? "bg-primary/10" : ""} ${franco ? "text-muted-foreground" : ""}`}>
              <span className="w-28 font-medium">{diaTxt(f)}{f === hoy && <span className="ml-1 text-xs text-primary">(hoy)</span>}</span>
              <span className="flex-1 space-y-0.5">
                {franco ? <div>Franco</div> : tramos.filter(t => !t.franco).map((t, i) => <div key={i}>{tramoTxt(t)}</div>)}
                {nota && <div className="text-xs italic">{nota}</div>}
              </span>
              {cambio && <Badge variant="outline" className="border-warning text-warning-foreground bg-warning/20">Cambio</Badge>}
            </div>
          );
        })}
      </div>
    </div>
  );
  const todas = [...dias.keys()].sort();
  return (
    <div className="space-y-4">
      {semana("Esta semana", todas.filter(f => f < corte))}
      {todas.some(f => f >= corte) && semana("Semana que viene", todas.filter(f => f >= corte))}
    </div>
  );
}
