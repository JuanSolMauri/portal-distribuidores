import { EnConstruccion } from "@/components/en-construccion";

export default function Documentacion() {
  return (
    <EnConstruccion
      titulo="Documents"
      descripcion="Technical and regulatory documents by brand and country."
      puntos={["Product certificates and registrations", "Safety data sheets", "Logistics conditions"]}
    />
  );
}
