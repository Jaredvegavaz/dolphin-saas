import Image from "next/image";
import { cn } from "@dolphin/ui";
import { Mascot } from "./Mascot";
import type { PanelSide } from "./tide";
import styles from "./water.module.css";

/** The Dolphin mascot behind a service cloche and crossed cutlery. */
export function ReefScene({ side, className }: { side: PanelSide; className?: string }) {
  return (
    <div className={cn("aspect-[44/33]", className)} aria-hidden="true">
      <div className="relative h-full w-full">
        <Mascot side={side} className="absolute top-[13%] left-[12%] w-[76%]" />
        <Image
          src="/mascota/campana.webp"
          alt=""
          width={360}
          height={223}
          className={cn(styles.bob, "absolute bottom-[9%] left-0 w-[29%]")}
        />
        <Image
          src="/mascota/cubiertos.webp"
          alt=""
          width={300}
          height={445}
          className={cn(styles.bobLate, "absolute right-[1%] bottom-[3%] w-[19%]")}
        />
      </div>
    </div>
  );
}
