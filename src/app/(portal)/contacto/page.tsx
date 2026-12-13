import { EnConstruccion } from "@/components/en-construccion";

export default function Contacto() {
  return (
    <EnConstruccion
      titulo="Contact"
      descripcion="Your contact people and an enquiry form."
      puntos={["Assigned account manager", "Logistics and marketing contacts", "Enquiry form by email"]}
    />
  );
}
