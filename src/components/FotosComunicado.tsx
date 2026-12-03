import { useEffect, useState } from "react";
import { urlsFotos } from "@/lib/fotos";

// Fotos de un comunicado (se abren grandes al tocarlas)
export function FotosComunicado({ fotos, obtenerToken }: { fotos: string[]; obtenerToken?: () => Promise<string> }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    if (!fotos?.length) return;
    let vivo = true;
    urlsFotos(fotos, obtenerToken).then(u => vivo && setUrls(u)).catch(() => {});
    return () => { vivo = false; };
  }, [fotos?.join("|")]);
  if (!fotos?.length) return null;
  if (!urls.length) return <p className="text-xs text-muted-foreground">Cargando fotos...</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((u, i) => (
        <a key={i} href={u} target="_blank" rel="noreferrer">
          <img src={u} alt={`Foto ${i + 1}`} className="h-28 w-28 object-cover rounded-md border" />
        </a>
      ))}
    </div>
  );
}
