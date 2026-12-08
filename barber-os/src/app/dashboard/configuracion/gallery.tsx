"use client";
import { useState } from "react";
import { ImageUpload } from "@/components/dashboard/image-upload";
import { Button } from "@/components/ui/button";
import { addGalleryImage, removeGalleryImage } from "./actions";

export function Gallery({ shopId, images }: { shopId: string; images: { id: string; url: string }[] }) {
  const [key, setKey] = useState(0);
  return (
    <div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {images.map((img) => (
          <div key={img.id} className="group relative aspect-square overflow-hidden rounded-xl bg-mist">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt="" className="size-full object-cover" />
            <form action={removeGalleryImage} className="absolute inset-x-1 bottom-1 opacity-0 transition-opacity group-hover:opacity-100">
              <input type="hidden" name="id" value={img.id} />
              <Button size="sm" variant="danger" className="w-full">Quitar</Button>
            </form>
          </div>
        ))}
      </div>
      <form key={key} action={async (fd) => { await addGalleryImage(fd); setKey((k) => k + 1); }} className="mt-4 flex flex-wrap items-center gap-3">
        <ImageUpload shopId={shopId} name="url" folder="gallery" />
        <Button size="sm" variant="secondary">Agregar a la galería</Button>
      </form>
    </div>
  );
}
