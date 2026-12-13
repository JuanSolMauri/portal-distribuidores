"use client";

export function Imprimir() {
  return (
    <button type="button" onClick={() => window.print()} className="min-h-10 rounded-lg border border-[#c5ced8] bg-white px-4 text-sm">
      Imprimir / PDF
    </button>
  );
}
