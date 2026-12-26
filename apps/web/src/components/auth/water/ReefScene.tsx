import Image from "next/image";
import { cn } from "@dolphin/ui";
import styles from "./water.module.css";

/** The Dolphin mascot leaping between a service cloche and crossed cutlery. */
export function ReefScene({ className }: { className?: string }) {
  return (
    <div className={cn("aspect-[44/33]", className)} aria-hidden="true">
      <div className="relative h-full w-full">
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
        <Image
          src="/mascota/delfin.webp"
          alt=""
          width={900}
          height={835}
          preload
          className={cn(styles.leap, "absolute top-0 left-[13%] w-[70%]")}
        />
      </div>
    </div>
  );
}
