// Ayudas compartidas de Organización institucional (fechas y horarios)

export const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

// Fecha local en formato AAAA-MM-DD
export function iso(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function desdeIso(s: string) {
  const [a, m, d] = s.split("-").map(Number);
  return new Date(a, m - 1, d);
}
export function sumarDias(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
// Lunes de la semana de esa fecha
export function lunesDe(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return sumarDias(x, -((x.getDay() + 6) % 7));
}
// "Sábado 06/12"
export function diaTxt(s: string) {
  const d = desdeIso(s);
  return `${DIAS[(d.getDay() + 6) % 7]} ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}
export const hora = (t?: string | null) => (t ? t.slice(0, 5).replace(/^0/, "") : "");
export const fechaHora = (s?: string | null) =>
  s ? new Date(s).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short", hour12: false }) : "—";

export type FilaHorario = {
  fecha: string; empleado_id: string; empleado: string; entrada: string | null; salida: string | null;
  sucursal_id: number | null; sucursal: string | null; franco: boolean; cambio: boolean; nota: string | null;
};

// Agrupa las filas por fecha (y opcionalmente por empleado)
export function porFecha(filas: FilaHorario[]) {
  const m = new Map<string, FilaHorario[]>();
  for (const f of filas) {
    if (!m.has(f.fecha)) m.set(f.fecha, []);
    m.get(f.fecha)!.push(f);
  }
  return m;
}

export const tramoTxt = (f: FilaHorario) =>
  f.franco ? "Franco" : `${hora(f.entrada)} a ${hora(f.salida)} hs${f.sucursal ? ` · ${f.sucursal}` : ""}`;
