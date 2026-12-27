import { SectionTabs } from "@/components/screen/SectionTabs";
import type { RestaurantFeature } from "@/lib/restaurant-features";

export const HR_TABS = ["schedules", "attendance", "payroll"] as const;
export type HrTab = (typeof HR_TABS)[number];

/** Everything about the people of the restaurant, in one row. */
export function StaffSectionTabs({
  active,
  hiddenFeatures,
  canManageTeam,
  onSelect,
}: {
  active: "team" | "lineup" | HrTab;
  hiddenFeatures: readonly RestaurantFeature[];
  canManageTeam: boolean;
  /** Given by the schedules screen, which already has its three parts loaded. */
  onSelect?: (tab: HrTab) => void;
}) {
  const local = (tab: HrTab) => (onSelect ? () => onSelect(tab) : undefined);
  const sections = [
    { id: "team", href: "/app/equipo", label: "Equipo" },
    ...(hiddenFeatures.includes("tables")
      ? []
      : [{ id: "lineup", href: "/app/alineacion", label: "Quién atiende hoy" }]),
    ...(hiddenFeatures.includes("schedules")
      ? []
      : [
          {
            id: "schedules",
            href: "/app/asistencia?ver=schedules",
            label: "Horarios",
            onSelect: local("schedules"),
          },
          {
            id: "attendance",
            href: "/app/asistencia",
            label: "Asistencia",
            onSelect: local("attendance"),
          },
          ...(canManageTeam
            ? [
                {
                  id: "payroll",
                  href: "/app/asistencia?ver=payroll",
                  label: "Nómina",
                  onSelect: local("payroll"),
                },
              ]
            : []),
        ]),
  ];
  return <SectionTabs label="Personal" sections={sections} active={active} />;
}
