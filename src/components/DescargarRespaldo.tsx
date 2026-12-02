import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const db = supabase as any;
// Librería para armar el Excel (se baja solo cuando se toca el botón)
const SHEETJS = "https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs";

const HOJAS: [string, string, string][] = [
  ["Órdenes", "ordenes", "created_at"],
  ["Historial órdenes", "ordenes_eventos", "created_at"],
  ["Pendientes", "reclamos", "created_at"],
  ["Historial pendientes", "reclamos_eventos", "created_at"],
  ["Notas de crédito", "notas_credito", "created_at"],
  ["Insumos", "pedidos_insumos", "created_at"],
];

async function leerTodo(tabla: string, orden: string) {
  const filas: any[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await db.from(tabla).select("*").order(orden).range(desde, desde + 999);
    if (error) throw new Error(`${tabla}: ${error.message}`);
    filas.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  // Listas y datos agrupados pasan a texto para que entren en una celda
  return filas.map(f => Object.fromEntries(Object.entries(f).map(([k, v]) => [
    k, Array.isArray(v) ? v.join(", ") : v && typeof v === "object" ? JSON.stringify(v) : v,
  ])));
}

// Solo para administradores: baja un Excel con todo lo del Hub
export function DescargarRespaldo() {
  const [trabajando, setTrabajando] = useState(false);
  const descargar = async () => {
    setTrabajando(true);
    try {
      const XLSX: any = await import(/* @vite-ignore */ SHEETJS);
      const libro = XLSX.utils.book_new();
      for (const [hoja, tabla, orden] of HOJAS) {
        const filas = await leerTodo(tabla, orden);
        XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet(filas.length ? filas : [{ "(sin datos)": "" }]), hoja);
      }
      XLSX.writeFile(libro, `respaldo-myphone-hub-${new Date().toLocaleDateString("en-CA")}.xlsx`);
      toast.success("Respaldo descargado");
    } catch (e: any) {
      toast.error(`No se pudo armar el respaldo: ${e?.message || e}`);
    } finally {
      setTrabajando(false);
    }
  };
  return (
    <Card className="border-dashed">
      <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">Respaldo de datos</p>
          <p className="text-sm text-muted-foreground">Excel con órdenes, pendientes, notas de crédito e insumos. Conviene bajarlo una vez por semana.</p>
        </div>
        <Button onClick={descargar} disabled={trabajando}><Download className="w-4 h-4 mr-1" />{trabajando ? "Armando..." : "Descargar respaldo"}</Button>
      </CardContent>
    </Card>
  );
}
