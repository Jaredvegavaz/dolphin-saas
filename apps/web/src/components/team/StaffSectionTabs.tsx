import { SectionTabs } from "@/components/screen/SectionTabs";
import type { RestaurantFeature } from "@/lib/restaurant-features";

const TEAM = { id: "team", href: "/app/equipo", label: "Equipo" };
const LINEUP = { id: "lineup", href: "/app/alineacion", label: "Quién atiende hoy" };
const ATTENDANCE = { id: "attendance", href: "/app/asistencia", label: "Horarios y asistencia" };

export function StaffSectionTabs({
  active,
  hiddenFeatures,
}: {
  active: "team" | "lineup" | "attendance";
  hiddenFeatures: readonly RestaurantFeature[];
}) {
  const sections = [
    TEAM,
    ...(hiddenFeatures.includes("tables") ? [] : [LINEUP]),
    ...(hiddenFeatures.includes("schedules") ? [] : [ATTENDANCE]),
  ];
  return <SectionTabs label="Personal" sections={sections} active={active} />;
}
