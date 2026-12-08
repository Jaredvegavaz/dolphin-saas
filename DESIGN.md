# Dolphin — Locked Spatial Design System (`DESIGN.md`)

Direction locked by product owner: **5 (Spatial Reef) + 4 (Spatial Aero)** — Warm Luminous Spatial UI inspired by visionOS materials, physical Z-depth, and tactile hospitality warmth.

## 1. Brand Identity
- **Logomark**: Minimalist jumping dolphin formed by two overlapping translucent arcs — **Lagoon Teal (`#0E7C86`)** dorsal body + **Luminous Coral (`#FF5E3A`)** belly/wave — housed inside a pearl frosted-glass squircle (`rx="24%"`) with a `1px` specular white inner highlight.
- **Wordmark**: `dolphin` set in geometric humanist sans (`Plus Jakarta Sans` / `Geist`), semibold `-0.02em` tracking, sentence/lowercase posture.

## 2. Color & Material Tokens (CSS Custom Properties Only)
All UI surfaces and colors MUST reference semantic CSS tokens declared in `@dolphin/ui` (`tokens.css`). Raw hex literals in app components are forbidden.

### Base Canvas & Spatial Glass Planes (Light — Reef + Aero Fusion)
- `--canvas-base`: `#F6F3EC` (Warm Sand / Limestone daylight backdrop)
- `--canvas-warm-glow`: subtle radial ambient wash (`rgba(255, 176, 32, 0.06)` + `rgba(14, 124, 134, 0.05)`)
- `--glass-plane-1` (Workspace base): `rgba(255, 252, 247, 0.68)` + `backdrop-filter: blur(24px) saturate(140%)`
- `--glass-plane-2` (Cards, table tiles, floating docks): `rgba(255, 254, 251, 0.82)` + `backdrop-filter: blur(28px) saturate(160%)`
- `--glass-plane-3` (Foreground checkout sheet, modals, popovers): `rgba(255, 255, 255, 0.92)` + `backdrop-filter: blur(36px) saturate(180%)`
- `--glass-rim-specular`: `inset 0 1px 0 0 rgba(255, 255, 255, 0.85), 0 0 0 1px rgba(24, 24, 27, 0.06)`
- `--elevation-1`: `0 4px 16px -4px rgba(24, 24, 27, 0.06), 0 1px 3px 0 rgba(24, 24, 27, 0.04)`
- `--elevation-2`: `0 14px 34px -8px rgba(24, 24, 27, 0.10), 0 4px 10px -2px rgba(24, 24, 27, 0.05)`
- `--elevation-3`: `0 28px 60px -12px rgba(24, 24, 27, 0.16), 0 8px 20px -4px rgba(24, 24, 27, 0.07)`

### Brand & Semantic Accents
- `--accent-primary` (Luminous Coral CTA — cobro, acciones primarias): `#FF5E3A` (hover `#F24E29`, active `#DF411D`, foreground `#FFFFFF`)
- `--accent-secondary` (Lagoon Teal — marca, navegación activa, selección de mesa): `#0E7C86` (soft tint `rgba(14, 124, 134, 0.12)`)
- `--status-available` (Seafoam / Herb Green — mesa libre, listo): `#25B86B`
- `--status-warning` (Sunlit Amber — cuenta solicitada, preparación media): `#FFB020`
- `--status-danger` (Coral Red — urgente, alergia, faltante): `#E53935`
- `--ink-primary`: `#18181B`
- `--ink-secondary`: `#52525B`
- `--ink-muted`: `#71717A`

### Spatial Dark Variant (KDS Cocina & Low-Light Mode)
- Same spatial geometry, capsule ornaments, specular `1px` top rim (`rgba(255,255,255,0.12)`), and Lagoon + Luminous Coral accents over deep smoked glass (`#101316` canvas, `rgba(24, 28, 33, 0.78)` planes) for high-heat/distance legibility in kitchen displays and dim dining rooms.

## 3. Spatial Architecture & Geometry
- **Detached Floating Ornaments**: Primary navigation lives in a detached vertical capsule dock (`border-radius: 9999px` or `24px`) floating alongside the main glass workspace; floor/category filters sit in a floating top pill bar.
- **Concentric Radii**: Outer window `28px`, elevated sheet `24px`, dish/table cards `18px`, inner controls & primary CTAs full pill (`9999px`) or `12px`.
- **Touch & Ergonomics**: Every tap target `>= 44x44px`; tabular numerals (`font-variant-numeric: tabular-nums`) on all prices, quantities, timers, and cash counts.
- **Fluid Motion (`apple-design` + `emil-design-eng`)**:
  - Animate `transform` and `opacity` only (`never transition: all`, never layout properties).
  - Spring physics on sheets, capsule indicators, and press feedback (`scale(0.97)` tactile press, `stiffness: 420, damping: 32`).
  - Instant `:focus-visible` ring (`2px` `--accent-secondary` with `2px` offset) and full `prefers-reduced-motion: reduce` support.
- **Anti-Slop Floor**: Zero purple-blue gradients, zero emojis as UI icons, zero tracked uppercase eyebrows, zero invented metrics. Real dish photography slots in POS product cards and storefront.
