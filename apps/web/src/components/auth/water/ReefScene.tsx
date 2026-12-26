import { useId } from "react";
import styles from "./water.module.css";

interface GradientProps {
  id: string;
  stops: readonly [string, string, string];
  horizontal?: boolean;
}

function Gradient({ id, stops, horizontal = false }: GradientProps) {
  return (
    <linearGradient
      id={id}
      x1="0"
      y1="0"
      x2={horizontal ? "1" : "0.25"}
      y2={horizontal ? "0" : "1"}
    >
      <stop offset="0" stopColor={`var(--${stops[0]})`} />
      <stop offset="0.45" stopColor={`var(--${stops[1]})`} />
      <stop offset="1" stopColor={`var(--${stops[2]})`} />
    </linearGradient>
  );
}

/** The dolphin of the brand mark leaping between a cloche and crossed cutlery. */
export function ReefScene({ className }: { className?: string }) {
  const id = useId();
  const teal = `${id}-teal`;
  const coral = `${id}-coral`;
  const steel = `${id}-steel`;
  const blade = `${id}-blade`;

  return (
    <svg viewBox="0 0 440 310" className={className} aria-hidden="true">
      <defs>
        <Gradient
          id={teal}
          stops={["reef-teal-light", "reef-teal", "reef-teal-dark"]}
        />
        <Gradient
          id={coral}
          stops={["reef-coral-light", "reef-coral", "reef-coral-dark"]}
        />
        <Gradient id={steel} stops={["steel-light", "steel", "steel-dark"]} />
        <Gradient
          id={blade}
          stops={["steel-dark", "steel-light", "steel"]}
          horizontal
        />
      </defs>

      {/* Service cloche */}
      <g transform="translate(-6 42) scale(0.86)">
        <g className={styles.bob}>
          <circle cx="70" cy="183" r="7.5" fill={`url(#${steel})`} />
          <path
            d="M18 244 C18 208 41 190 70 190 C99 190 122 208 122 244 Z"
            fill={`url(#${steel})`}
          />
          <path
            d="M32 234 C34 214 45 203 58 199"
            fill="none"
            stroke="var(--steel-light)"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <rect
            x="8"
            y="244"
            width="124"
            height="10"
            rx="5"
            fill={`url(#${steel})`}
          />
        </g>
      </g>

      {/* Crossed fork and knife */}
      <g transform="translate(74 62) scale(0.84)">
        <g className={styles.bobLate}>
          <g transform="rotate(-27 368 220)">
            <path
              d="M352 150 V178 C352 188 358 192 364 194 L362 288 C362 296 374 296 374 288 L372 194 C378 192 384 188 384 178 V150 C384 146 379 146 379 150 V175 H374 V149 C374 145 368 145 368 149 V175 H363 V150 C363 146 352 146 352 150 Z"
              fill={`url(#${steel})`}
            />
          </g>
          <g transform="rotate(27 368 220)">
            <path
              d="M362 148 C378 156 384 180 380 212 H372 L374 288 C374 296 362 296 362 288 Z"
              fill={`url(#${blade})`}
            />
          </g>
        </g>
      </g>

      {/* Dolphin */}
      <g transform="translate(-52 -30) scale(1.2)">
        <g className={styles.leap}>
          {/* Far flipper */}
          <path
            d="M246 142 C252 164 248 182 236 196 C226 182 224 160 232 142 Z"
            fill="var(--reef-teal-dark)"
          />
          {/* Back, dorsal fin, beak and tail */}
          <path
            d="M118 236 C118 164 146 98 196 74 C194 54 184 40 168 30 C196 30 220 42 234 64 C272 66 300 84 312 112 C326 117 340 125 347 134 C351 141 345 147 336 146 C322 145 308 146 296 150 C240 132 184 158 150 226 C160 238 166 250 164 264 C150 260 140 254 132 246 C120 254 106 257 92 254 C96 244 106 238 118 236 Z"
            fill={`url(#${teal})`}
          />
          {/* Belly, the coral arc of the mark */}
          <path
            d="M150 226 C176 152 240 112 312 140 C322 143 332 145 340 146 C334 153 322 155 312 154 C250 186 196 166 150 226 Z"
            fill={`url(#${coral})`}
          />
          {/* Light along the back */}
          <path
            d="M134 200 C144 146 172 102 214 88 C246 78 278 88 294 106"
            fill="none"
            stroke="var(--water-foam)"
            strokeOpacity="0.75"
            strokeWidth="6"
            strokeLinecap="round"
          />
          {/* Near flipper */}
          <path
            d="M262 146 C266 172 256 194 236 208 C226 190 228 164 240 146 Z"
            fill={`url(#${teal})`}
          />
          <circle cx="299" cy="124" r="4.6" fill="var(--water-abyss)" />
          <circle cx="300.6" cy="122.4" r="1.5" fill="var(--water-ink)" />
        </g>
      </g>
    </svg>
  );
}
