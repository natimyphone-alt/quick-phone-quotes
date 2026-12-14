import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Copy } from "lucide-react";

// Calculadora de precios de iPhone (solo la ve Nati).
// Opción 1: precio del técnico × un multiplicador según el rango.
// Opción 2: (precio + 6.000 + un adicional según el rango) × 1,21.
// Se pasa la mayor de las dos, redondeada hacia arriba al mil.
const plata = (n: number) => "$" + Math.round(n).toLocaleString("es-AR");

export function multiplicadorIphone(p: number) {
  if (p <= 40000) return 3;
  if (p <= 100000) return 2.5;
  if (p <= 250000) return 2;
  return 1.8;
}

export function adicionalIphone(p: number) {
  // Menos de 100.000: se suma el número redondo para abajo (35.000 → 30.000; 95.000 → 90.000), mínimo 10.000
  if (p < 100000) return Math.max(10000, Math.floor(p / 10000) * 10000);
  if (p <= 200000) return 100000;
  return 150000;
}

export function calcularIphone(p: number) {
  const mult = multiplicadorIphone(p);
  const op1 = p * mult;
  const adicional = adicionalIphone(p);
  const op2 = (p + 6000 + adicional) * 1.21;
  const mayor = Math.max(op1, op2);
  return { mult, op1, adicional, op2, mayor, final: Math.ceil(mayor / 1000) * 1000, gana: op1 >= op2 ? 1 : 2 };
}

export function CalculadoraIphone() {
  const [valor, setValor] = useState("");
  const p = Number(valor) || 0;
  const r = p > 0 ? calcularIphone(p) : null;
  const copiar = async () => {
    if (!r) return;
    try {
      await navigator.clipboard.writeText(String(r.final));
      toast.success("Precio copiado");
    } catch {
      toast.error("No se pudo copiar");
    }
  };
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Calculadora iPhone</CardTitle>
        <CardDescription>Cargá el precio que te pasó el técnico y te da el precio para pasar. Solo la ves vos.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1 max-w-xs">
          <Label>Precio del técnico ($)</Label>
          <Input inputMode="numeric" autoFocus placeholder="Ej: 60000" value={valor}
            onChange={e => setValor(e.target.value.replace(/[^\d]/g, ""))} className="text-lg h-11" />
        </div>
        {r && (
          <>
            <div className="rounded-lg border-2 border-primary bg-primary/5 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm text-muted-foreground">Precio para pasar</div>
                <div className="text-3xl font-bold">{plata(r.final)}</div>
              </div>
              <Button variant="outline" onClick={copiar}><Copy className="w-4 h-4 mr-1" />Copiar</Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className={`rounded-md border p-3 space-y-1 ${r.gana === 1 ? "border-success bg-success/10" : ""}`}>
                <div className="font-semibold">Opción 1 {r.gana === 1 && "· la mayor"}</div>
                <div>{plata(p)} × {String(r.mult).replace(".", ",")}</div>
                <div className="font-bold">{plata(r.op1)}</div>
              </div>
              <div className={`rounded-md border p-3 space-y-1 ${r.gana === 2 ? "border-success bg-success/10" : ""}`}>
                <div className="font-semibold">Opción 2 {r.gana === 2 && "· la mayor"}</div>
                <div>({plata(p)} + $6.000 + {plata(r.adicional)}) × 1,21</div>
                <div className="font-bold">{plata(r.op2)}</div>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Se pasa la mayor ({plata(r.mayor)}) redondeada hacia arriba al mil.</p>
          </>
        )}
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Ver las reglas</summary>
          <div className="pt-2 space-y-1">
            <div><b>Opción 1:</b> hasta $40.000 × 3 · hasta $100.000 × 2,5 · hasta $250.000 × 2 · más de $250.000 × 1,8.</div>
            <div><b>Opción 2:</b> (precio + $6.000 + adicional) × 1,21. Adicional: menos de $100.000 el número redondo para abajo (35.000 → 30.000) · de $100.000 a $200.000 → $100.000 · más de $200.000 → $150.000.</div>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}
