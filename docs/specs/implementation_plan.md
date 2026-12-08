# Dolphin SaaS v2 — Plan maestro

Fuentes: [auditoría legacy](audit_dolphin_legacy.md) · [spec POS](spec_odoo_pos.md) · [spec inventario](spec_odoo_inventory.md) · [spec finanzas/RR.HH./CRM](spec_odoo_finance_hr_crm.md)

> [!IMPORTANT]
> Odoo es LGPLv3: reimplementamos **conceptos y flujos** en TypeScript, sin copiar código. Las specs son clean-room.

## 1. Decisiones de arquitectura

| Área | Decisión | Por qué |
|---|---|---|
| Repo | Monorepo pnpm + Turborepo en `~/Escritorio/dolphin saas` | Separar dominio puro, UI y app |
| App | Next.js 16 (App Router, RSC, Server Actions) + React 19 + TS strict | Continuidad con legacy |
| DB | PostgreSQL + Prisma; dinero en centavos `Int`, cantidades `Decimal` | Spec + legacy |
| Multi-tenant | `organizationId` + `locationId` (sucursal) en todo; extensión de Prisma que inyecta el tenant **y** Row-Level Security en Postgres como segunda barrera | El legacy filtraba a mano y tenía IDOR |
| Auth | Better Auth (email+password, verificación de correo, organizaciones, invitaciones) + PIN de empleado (argon2) para terminales | Propio, sin lock-in |
| Tiempo real | Interfaz `realtime` con adaptador Supabase Realtime (broadcast); reemplazable | El SSE en memoria no funciona en serverless |
| Offline | IndexedDB (Dexie) + cola idempotente por UUID (portamos `offline-queue` legacy) | POS/KDS/meseros siguen sin internet |
| Jobs | Tabla outbox + Vercel Cron (factura global, alertas de reorden, auto-checkout) | Simple, sin servicio extra |
| Archivos | Almacenamiento S3-compatible (Supabase Storage/R2), nunca base64 en DB | Bug legacy |
| Correo | Resend | Registro, invitaciones, CFDI |
| CFDI | Adaptador PAC (Facturama, sandbox primero) | Timbrado externo |
| Validación | Zod en cada frontera (actions, route handlers, webhooks) | Legacy no validaba |
| Observabilidad | Sentry + logs estructurados | Lanzamiento |
| Deploy | Vercel + Postgres administrado; `Dockerfile` listo para VPS | Escala y salida |
| Dominio | Variable `APP_URL`; tiendas por ruta `/r/[slug]` hasta tener dominio, luego subdominios | Sin bloquear por dominio |

### Estructura
```
apps/web            Next.js: marketing, /app (panel), /pos, /meseros, /cocina, /r/[slug] (tienda + QR), /factura
packages/domain     Lógica pura testeada: impuestos MX, combos, splits, KDS, AVCO, recetas, UoM, reorden, contabilidad
packages/db         Prisma schema, migraciones, RLS, seeds, cliente con tenant
packages/ui         Design system: tokens, componentes (Radix + Tailwind v4 + Motion), iconos
packages/printing   ESC/POS + raster (portado del legacy)
packages/i18n       es-MX (listo para en)
```

## 2. Diseño (dirección B, vibrante y amigable)
- Tokens de marca en `packages/ui` (color, tipo, radios, sombras, motion); claro + oscuro; el KDS usa variante oscura del mismo sistema.
- Motion: resortes interrumpibles (skills `apple-design`, `emil-design-eng`, `animation-*`), `prefers-reduced-motion` siempre.
- Toasts con Sonner; tablas, sheets, command palette (⌘K), skeletons, estados vacíos ilustrados con fotos reales.
- Táctil primero en POS/meseros (objetivos ≥ 44 px), accesibilidad WCAG AA (skill `a11y-debugging`).
- Landing con skill `hallmark`; auditoría visual con capturas en cada fase.

## 3. Fases (cada una con subagentes en paralelo)

| Fase | Contenido | Tracks paralelos |
|---|---|---|
| **F0 Cimientos** | Monorepo, CI (lint, typecheck, test), design system base, schema núcleo (Organization, Location, User, Membership, Employee), auth + registro + onboarding (crear restaurante, sucursal, menú de ejemplo), shell de la app | UI-kit · DB/auth · domain-port (lógica legacy + tests) |
| **F1 Catálogo + POS** | Categorías, productos, variantes, modificadores, combos, listas de precios, motor de impuestos MX (IVA 16/8/0, IEPS en cascada), plano de mesas editable, órdenes, cursos, división de cuenta, pagos, propinas, sesiones de caja con arqueo, impresión | catálogo · motor fiscal · POS UI · caja/impresión |
| **F2 Cocina + Meseros** | KDS con estaciones y deltas, alergias, PWA meseros, realtime, offline, roles PIN | KDS · meseros · realtime/offline |
| **F3 Inventario** | Insumos, UoM, recetas con sub-recetas y merma, descuento automático por venta, conteos, mermas, proveedores, órdenes de compra, recepción, sugerencias de reorden, food cost % | modelo/algoritmos · UI inventario · compras |
| **F4 Clientes + Tienda** | CRM, lealtad, cupones, tienda en línea `/r/[slug]`, QR en mesa (autoservicio), zonas de entrega, multi-sucursal, integración delivery (Rappi/DiDi/Uber vía extensión legacy) | CRM/lealtad · tienda/QR · delivery |
| **F5 Finanzas + CFDI** | Pólizas automáticas, catálogo SAT reducido, gastos, facturas de proveedor, reportes (ventas, P&L, flujo), autofacturación con QR, factura global | contabilidad · CFDI · reportes |
| **F6 RR.HH.** | Empleados, horarios, reloj checador (kiosco PIN), aprobación de asistencias, exportación de nómina | — |
| **F7 Lanzamiento** | Landing, legales (términos, privacidad LFPDPPP), prueba gratis, auditoría de seguridad, e2e Playwright, rendimiento, backups, Docker, docs | landing · QA/seguridad · ops |

Cada fase cierra con: `turbo lint typecheck test build` en verde, e2e del flujo principal, revisión de código (skill `requesting-code-review`) y capturas de UI para tu aprobación.

## 4. Orquestación
- Yo (Opus): arquitectura, schema, contratos entre paquetes, revisión y decisiones.
- Subagentes Gemini Pro: implementación por track en workspaces aislados; Gemini Flash: investigación, boilerplate y pruebas.
- Cada fase se divide en tareas con criterios de terminado y archivos asignados para que los tracks no choquen.

## 5. Pendiente de tu lado
- Elegir la identidad de marca (opciones 1, 2 o 3).
- Más adelante: dominio, cuenta de Facturama (sandbox es gratis), Resend, y Postgres (Supabase o Neon) para producción.
