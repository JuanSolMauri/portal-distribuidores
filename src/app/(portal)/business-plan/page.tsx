import { EnConstruccion } from "@/components/en-construccion";

export default function BusinessPlan() {
  return (
    <EnConstruccion
      titulo="Business Plan"
      descripcion="Yearly form per brand that you fill in and send for review."
      puntos={[
        "Sales targets per quarter, in units and euros",
        "Channels, key accounts and marketing actions with budget",
        "Save a draft, send it and receive comments or approval",
      ]}
    />
  );
}
