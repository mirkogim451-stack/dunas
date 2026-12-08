"use client";
import { useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** Sube una imagen al bucket "media" dentro de la carpeta de la barbería y guarda la URL en un input oculto. */
export function ImageUpload({ shopId, name, defaultValue, folder, round, className }: {
  shopId: string; name: string; defaultValue?: string | null; folder: string; round?: boolean; className?: string;
}) {
  const [url, setUrl] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function onFile(file: File) {
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return setError("Formato no permitido (JPG, PNG o WebP).");
    if (file.size > 5 * 1024 * 1024) return setError("La imagen supera 5 MB.");
    setBusy(true);
    const ext = file.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${shopId}/${folder}/${crypto.randomUUID()}.${ext}`;
    const supabase = createClient();
    const { error: upErr } = await supabase.storage.from("media").upload(path, file, { contentType: file.type, upsert: false });
    setBusy(false);
    if (upErr) return setError("No se pudo subir la imagen.");
    setUrl(supabase.storage.from("media").getPublicUrl(path).data.publicUrl);
  }

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <input type="hidden" name={name} value={url} />
      <button type="button" onClick={() => input.current?.click()} disabled={busy}
        className={cn("relative grid size-16 shrink-0 place-items-center overflow-hidden border border-dashed border-line bg-mist text-ink/40 hover:border-ink/30",
          round ? "rounded-full" : "rounded-xl")}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="size-full object-cover" />
        ) : <ImagePlus className="size-5" strokeWidth={1.6} />}
        {busy && <span className="absolute inset-0 grid place-items-center bg-white/70 text-[11px]">Subiendo…</span>}
      </button>
      <div className="text-xs text-ink/45">
        <button type="button" className="font-medium text-ink" onClick={() => input.current?.click()}>{url ? "Cambiar" : "Subir imagen"}</button>
        {url && <button type="button" className="ml-3 inline-flex items-center gap-1 hover:text-red-600" onClick={() => setUrl("")}><X className="size-3" />Quitar</button>}
        <p className="mt-0.5">JPG, PNG o WebP · máx. 5 MB</p>
        {error && <p className="text-red-600">{error}</p>}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
    </div>
  );
}
