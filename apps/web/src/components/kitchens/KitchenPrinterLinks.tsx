import { SectionTabs } from "@/components/screen/SectionTabs";
import { esMxMessages } from "@/lib/i18n";

const SCREENS = [
  { id: "kitchens", label: esMxMessages.navigation.kitchens, href: "/app/cocinas" },
  { id: "printers", label: esMxMessages.navigation.printers, href: "/app/impresoras" },
] as const;

/** Kitchens and printers share one entry in the menu: this moves between the two. */
export function KitchenPrinterLinks({ current }: { current: (typeof SCREENS)[number]["id"] }) {
  return <SectionTabs label="Cocinas e impresoras" sections={SCREENS} active={current} />;
}
