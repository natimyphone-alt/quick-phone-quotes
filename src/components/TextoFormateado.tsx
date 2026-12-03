import type { ReactNode } from "react";

// Muestra textos escritos con un formato simple:
//   # Título   ## Subtítulo   ### Sub-subtítulo
//   - punto de lista          > cita destacada
//   **negrita**   *cursiva*   | tabla | con | columnas |
function enLinea(texto: string): ReactNode[] {
  const partes: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(texto))) {
    if (m.index > ultimo) partes.push(texto.slice(ultimo, m.index));
    partes.push(m[1] !== undefined ? <strong key={i++}>{enLinea(m[1])}</strong> : <em key={i++}>{m[2]}</em>);
    ultimo = re.lastIndex;
  }
  if (ultimo < texto.length) partes.push(texto.slice(ultimo));
  return partes;
}

const celdas = (l: string) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());

export function TextoFormateado({ texto, className = "" }: { texto: string; className?: string }) {
  const lineas = (texto || "").replace(/\r/g, "").split("\n");
  const bloques: ReactNode[] = [];
  let k = 0;
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    const t = l.trim();
    if (!t) continue;
    if (t.startsWith("### ")) bloques.push(<h4 key={k++} className="font-semibold mt-3">{enLinea(t.slice(4))}</h4>);
    else if (t.startsWith("## ")) bloques.push(<h3 key={k++} className="text-base font-bold mt-5 text-primary">{enLinea(t.slice(3))}</h3>);
    else if (t.startsWith("# ")) bloques.push(<h2 key={k++} className="text-xl font-bold">{enLinea(t.slice(2))}</h2>);
    else if (t.startsWith("> ")) bloques.push(
      <blockquote key={k++} className="border-l-4 border-primary bg-primary/5 rounded-r px-3 py-2">{enLinea(t.slice(2))}</blockquote>);
    else if (/^[-•] /.test(t)) {
      const items: string[] = [];
      while (i < lineas.length && /^[-•] /.test(lineas[i].trim())) { items.push(lineas[i].trim().slice(2)); i++; }
      i--;
      bloques.push(<ul key={k++} className="list-disc pl-5 space-y-1">{items.map((x, j) => <li key={j}>{enLinea(x)}</li>)}</ul>);
    } else if (t.startsWith("|")) {
      const filas: string[][] = [];
      while (i < lineas.length && lineas[i].trim().startsWith("|")) {
        if (!/^\|[\s|:-]+\|$/.test(lineas[i].trim())) filas.push(celdas(lineas[i]));
        i++;
      }
      i--;
      const [cab, ...resto] = filas;
      bloques.push(
        <div key={k++} className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead><tr>{cab.map((c, j) => <th key={j} className="border bg-muted px-2 py-1 text-left">{enLinea(c)}</th>)}</tr></thead>
            <tbody>{resto.map((f, a) => <tr key={a}>{f.map((c, j) => <td key={j} className="border px-2 py-1 align-top">{enLinea(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>);
    } else bloques.push(<p key={k++}>{enLinea(t)}</p>);
  }
  return <div className={`space-y-2 text-sm leading-relaxed ${className}`}>{bloques}</div>;
}
