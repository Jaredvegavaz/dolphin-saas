import { encode } from "uqr";

/** A code any phone camera reads. Always dark on white: cameras need the contrast. */
export function QrCodeImage({ value, label }: { value: string; label: string }) {
  const { data, size } = encode(value, { ecc: "M", border: 2 });
  const path = data
    .flatMap((row, y) => row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : "")))
    .join("");
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="aspect-square w-full rounded-[var(--radius-control)] bg-white text-black"
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}
