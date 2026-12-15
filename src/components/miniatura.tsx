"use client";

import { useState } from "react";

/** Foto pequeña de la tarjeta; si no carga, se queda el texto del tipo de archivo. */
export function Miniatura({ src, alt, texto }: { src: string; alt: string; texto: string }) {
  const [fallo, setFallo] = useState(false);
  if (fallo) return <>{texto}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFallo(true)} className="h-full w-full bg-white object-contain" />
  );
}
