import { EnConstruccion } from "@/components/en-construccion";

export default function Contrato() {
  return (
    <EnConstruccion
      titulo="Contract"
      descripcion="Your current distribution contract and its annexes, to view and download."
      puntos={["Term, territory and brands", "Contract and annexes in PDF", "Reminder before expiry"]}
    />
  );
}
