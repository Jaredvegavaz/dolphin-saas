import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_CURRENCY,
  DEFAULT_LOCALE,
  DEFAULT_TIMEZONE,
  LocaleSchema,
  type MessageKey,
  createTranslator,
  enMessages,
  enUsMessages,
  esMxMessages,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercentFromBps,
  formatTime,
  getMessages,
  resolveLocale,
} from "./index";

function collectLeafEntries(
  obj: Record<string, unknown>,
  prefix = ""
): Array<[string, unknown]> {
  const entries: Array<[string, unknown]> = [];
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      entries.push(...collectLeafEntries(value as Record<string, unknown>, path));
    } else {
      entries.push([path, value]);
    }
  }
  return entries.sort(([a], [b]) => a.localeCompare(b));
}

function extractPlaceholders(template: string): string[] {
  return Array.from(template.matchAll(/\{([a-zA-Z0-9_]+)\}/g), (m) => m[1] ?? "").sort();
}

describe("@dolphin/i18n", () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock("./locales/en");
  });

  describe("locale schema and resolution", () => {
    it("defaults to es-MX locale", () => {
      expect(DEFAULT_LOCALE).toBe("es-MX");
      expect(LocaleSchema.parse(DEFAULT_LOCALE)).toBe("es-MX");
      expect(LocaleSchema.parse("en")).toBe("en");
      expect(() => LocaleSchema.parse("fr")).toThrow();
    });

    it("resolves canonical, regional, and fallback locales", () => {
      expect(resolveLocale("es-MX")).toBe("es-MX");
      expect(resolveLocale("es")).toBe("es-MX");
      expect(resolveLocale("es-419")).toBe("es-MX");
      expect(resolveLocale("en")).toBe("en");
      expect(resolveLocale("en-US")).toBe("en");
      expect(resolveLocale("  EN_us ")).toBe("en");
      expect(resolveLocale("fr-FR")).toBe("es-MX");
      expect(resolveLocale("")).toBe("es-MX");
      expect(resolveLocale(null)).toBe("es-MX");
      expect(resolveLocale(undefined)).toBe("es-MX");
    });

    it("returns the matching message catalog and en-US alias", () => {
      expect(getMessages()).toBe(esMxMessages);
      expect(getMessages("es")).toBe(esMxMessages);
      expect(getMessages("en")).toBe(enMessages);
      expect(getMessages("en-US")).toBe(enMessages);
      expect(enUsMessages).toBe(enMessages);
    });
  });

  describe("message catalogs", () => {
    it("maintains exact recursive key parity and non-empty strings across es-MX and en", () => {
      const esEntries = collectLeafEntries(esMxMessages);
      const enEntries = collectLeafEntries(enMessages);

      expect(esEntries.map(([k]) => k)).toEqual(enEntries.map(([k]) => k));
      expect(esEntries.length).toBeGreaterThan(100);

      for (const [key, value] of [...esEntries, ...enEntries]) {
        expect(typeof value, `Expected string at ${key}`).toBe("string");
        expect((value as string).trim().length, `Empty string at ${key}`).toBeGreaterThan(0);
      }
    });

    it("preserves identical interpolation placeholders across es-MX and en", () => {
      const esMap = new Map(collectLeafEntries(esMxMessages));
      const enMap = new Map(collectLeafEntries(enMessages));

      for (const [key, esVal] of esMap) {
        const enVal = enMap.get(key);
        expect(typeof enVal).toBe("string");
        expect(
          extractPlaceholders(enVal as string),
          `Placeholder mismatch at ${key}`
        ).toEqual(extractPlaceholders(esVal as string));
      }
    });
  });

  describe("createTranslator", () => {
    it("translates nested keys in es-MX and en / en-US", () => {
      const es = createTranslator("es-MX");
      const en = createTranslator("en-US");

      expect(es.locale).toBe("es-MX");
      expect(en.locale).toBe("en");

      expect(es.t("auth.login")).toBe("Iniciar sesión");
      expect(en.t("auth.login")).toBe("Sign in");
      expect(es.t("commandPalette.groups.navigation")).toBe("Navegación");
      expect(en.t("commandPalette.actions.openKds")).toBe("Open kitchen display");
      expect(es.t("emptyStates.orders.title")).toBe("Sin órdenes activas");
      expect(en.t("roles.waiter")).toBe("Waiter");
      expect(es.t("pinPad.submit")).toBe("Desbloquear");
      expect(en.t("theme.dark")).toBe("Dark");

      expect(es.t("navigation.cash")).toBe("Caja y turnos");
      expect(en.t("navigation.cash")).toBe("Cash & Shifts");
      expect(es.t("navigation.printers")).toBe("Impresoras");
      expect(en.t("navigation.printers")).toBe("Printers");
      expect(es.t("navigation.kds")).toBe("Pantalla de cocina");
      expect(en.t("navigation.kds")).toBe("Kitchen");
      expect(es.t("navigation.waiter")).toBe("Meseros");
      expect(en.t("navigation.waiter")).toBe("Waiter");

      expect(es.t("catalog.snooze.title")).toBe("Agotado temporalmente");
      expect(es.t("catalog.snooze.forHours", { hours: 3 })).toBe("Por 3 h");
      expect(en.t("catalog.snooze.forHours", { hours: 3 })).toBe("For 3 h");
      expect(es.t("floorPlan.statuses.checkRequested")).toBe("Cuenta solicitada");
      expect(en.t("floorPlan.statuses.merged")).toBe("Merged");
      expect(es.t("pos.courses.fireCourse")).toBe("Marchar tiempo");
      expect(es.t("pos.splitBill.equalParts")).toBe("Partes iguales");
      expect(es.t("pos.allergy.allergensList", { allergens: "Nueces" })).toBe(
        "Alérgenos: Nueces"
      );
      expect(es.t("cash.session.blindCount")).toBe("Cerrar caja");
      expect(en.t("cash.variance.title")).toBe("Overage / Shortage");
      expect(es.t("printers.config.paperWidthOption")).toBe("80mm / 58mm");
      expect(es.t("printers.queue.statusPrinting")).toBe("Imprimiendo");

      expect(es.t("kds.title")).toBe("Cocina");
      expect(en.t("kds.title")).toBe("Kitchen");
      expect(es.t("kds.stations.all")).toBe("Todas las estaciones");
      expect(es.t("kds.columns.readyForPickup")).toBe("Listos sin recoger");
      expect(es.t("kds.actions.confirmAllergy")).toBe("Confirmar alergia");
      expect(es.t("kds.allergy.banner")).toBe(
        "Alerta médica de alergia — requiere confirmación"
      );
      expect(es.t("kds.shiftSummary.title")).toBe("Resumen de turno");
      expect(es.t("kds.shiftSummary.minutesValue", { minutes: 12 })).toBe("12 min");
      expect(es.t("kds.audio.ttsEnabled")).toBe("Lectura en voz alta activa");
      expect(es.t("kds.wakeLock.active")).toBe("Pantalla activa");
      expect(es.t("kds.history.completedAt", { time: "14:20" })).toBe(
        "Completado a las 14:20"
      );

      expect(es.t("waiter.title")).toBe("Dolphin Meseros");
      expect(en.t("waiter.title")).toBe("Dolphin Waiter");
      expect(es.t("waiter.tabs.readyToServe")).toBe("Listos para entregar");
      expect(es.t("waiter.actions.pickupDishes")).toBe("Recoger platillos");
      expect(es.t("waiter.messages.toKitchen")).toBe("Mensaje a cocina");
      expect(es.t("waiter.roleRestriction.title")).toBe(
        "Acceso exclusivo para meseros"
      );

      expect(es.t("offline.states.online")).toBe("En línea");
      expect(es.t("offline.states.syncConflict")).toBe(
        "Conflicto de sincronización"
      );
      expect(es.t("offline.states.sessionExpired")).toBe("Sesión expirada");
      expect(es.t("offline.actions.retryNow")).toBe("Reintentar ahora");
      expect(es.t("offline.actions.dismiss")).toBe("Descartar");
      expect(es.t("offline.details.pendingCount", { count: 3 })).toBe(
        "3 operaciones pendientes"
      );

      expect(es.t("navigation.purchasing")).toBe("Compras");
      expect(en.t("navigation.purchasing")).toBe("Purchasing");

      expect(es.t("inventory.tabs.balances")).toBe("Existencias");
      expect(es.t("inventory.zones.coldRoom")).toBe("Cámara fría");
      expect(es.t("inventory.kardex.title")).toBe("Movimientos");
      expect(es.t("inventory.waste.title")).toBe("Registrar merma");
      expect(es.t("inventory.cycleCount.blindMode")).toBe("Contar sin ver la existencia esperada");
      expect(es.t("inventory.warnings.lowStockBanner", { count: 4 })).toBe(
        "4 insumos debajo del punto de reorden"
      );
      expect(en.t("inventory.uom.conversionExample", { from: "kg", factor: 1000, to: "g" })).toBe(
        "1 kg = 1000 g"
      );

      expect(es.t("recipes.title")).toBe("Recetas y costos");
      expect(es.t("recipes.fields.yieldPercent")).toBe("Rendimiento %");
      expect(es.t("recipes.fields.cookingLoss")).toBe("Merma de cocción");
      expect(es.t("recipes.costing.foodCostPercent")).toBe("Costo %");
      expect(es.t("recipes.batches.title")).toBe("Producción en lote");
      expect(en.t("recipes.costing.grossMargin")).toBe("Gross margin");

      expect(es.t("purchasing.reorder.title")).toBe("Qué comprar hoy");
      expect(es.t("purchasing.states.partial")).toBe("Parcial");
      expect(es.t("purchasing.receiving.backorder")).toBe("Backorder");
      expect(es.t("purchasing.receiving.closePartial")).toBe("Cerrar parcial");
      expect(en.t("purchasing.orders.receiveGoods")).toBe("Receive goods");

      expect(es.t("crm.title")).toBe("Clientes");
      expect(en.t("crm.title")).toBe("Customers");
      expect(es.t("crm.searchPlaceholder")).toBe("Buscar por teléfono o nombre");
      expect(es.t("crm.segments.inactive30d")).toBe("Inactivos >30d");
      expect(en.t("crm.segments.birthdayMonth")).toBe("Birthday this month");
      expect(es.t("crm.visitHistory.pointsEarned", { points: 25 })).toBe("+25 pts");

      expect(es.t("loyalty.title")).toBe("Programa de lealtad");
      expect(en.t("loyalty.title")).toBe("Loyalty program");
      expect(es.t("loyalty.coupons.title")).toBe("Cupones y promociones");
      expect(es.t("loyalty.coupons.applyCoupon")).toBe("Aplicar cupón");
      expect(es.t("loyalty.coupons.invalidOrExpired")).toBe("Cupón inválido o expirado");
      expect(en.t("loyalty.pointsAdjustment.currentBalance", { points: 120 })).toBe(
        "Current balance: 120 pts"
      );

      expect(es.t("storefront.title")).toBe("Pedir en línea");
      expect(es.t("storefront.modes.pickup")).toBe("Recoger en sucursal");
      expect(es.t("storefront.modes.delivery")).toBe("A domicilio");
      expect(es.t("storefront.deliveryZone.title")).toBe("Verifica tu código postal");
      expect(es.t("storefront.cart.title")).toBe("Tu pedido");
      expect(es.t("storefront.checkout.title")).toBe("Confirmar pedido");
      expect(es.t("storefront.qrTable.title")).toBe("Ordenar desde tu mesa");
      expect(es.t("storefront.tracking.title")).toBe("Seguimiento de pedido");
      expect(es.t("storefront.tracking.statuses.received")).toBe("Recibido");
      expect(es.t("storefront.tracking.statuses.inPrep")).toBe("En preparación");
      expect(es.t("storefront.tracking.statuses.ready")).toBe("Listo");
      expect(es.t("storefront.tracking.statuses.delivered")).toBe("Entregado");
      expect(en.t("storefront.tracking.statuses.inPrep")).toBe("In preparation");

      expect(es.t("deliveryApps.title")).toBe("Apps de entrega — Rappi, DiDi, Uber");
      expect(en.t("deliveryApps.title")).toBe("Delivery apps — Rappi, DiDi, Uber");
      expect(es.t("deliveryApps.fields.webhookUrl")).toBe("URL del webhook");
      expect(es.t("deliveryApps.fields.hmacSecret")).toBe("Secreto HMAC");
      expect(en.t("deliveryApps.testWebhook.statusSuccess", { code: 200 })).toBe(
        "Connection verified (200 OK)"
      );

      expect(es.t("navigation.hr")).toBe("Asistencia y horarios");
      expect(en.t("navigation.hr")).toBe("Attendance and schedules");

      expect(es.t("finance.title")).toBe("Finanzas y contabilidad");
      expect(en.t("finance.title")).toBe("Finance & Accounting");
      expect(es.t("finance.tabs.journalEntries")).toBe("Pólizas SAT");
      expect(es.t("finance.pnl.netIncome")).toBe("Utilidad neta");
      expect(es.t("finance.expenses.sources.reimburse")).toBe("Por reembolsar al empleado");

      expect(es.t("cfdi.issuer.title")).toBe("Datos fiscales del emisor");
      expect(es.t("cfdi.globalInvoice.stampAction")).toBe("Timbrar Factura Global");
      expect(es.t("cfdi.cancelModal.motives.m01")).toContain("01 —");
      expect(en.t("cfdi.invoices.tabs.stamped")).toBe("Stamped");

      expect(es.t("selfInvoice.lookup.prompt")).toBe("Ingresa el código y PIN de tu ticket");
      expect(es.t("selfInvoice.form.submit")).toBe("Generar factura CFDI 4.0");
      expect(en.t("selfInvoice.result.downloadXml")).toBe("Download XML");

      expect(es.t("hr.title")).toBe("Asistencia y turnos");
      expect(en.t("hr.title")).toBe("Attendance & Shifts");
      expect(es.t("hr.kiosk.clockIn")).toBe("Registrar entrada");
      expect(es.t("hr.statuses.validated")).toBe("Validada");
      expect(es.t("hr.payroll.downloadCsv")).toBe("Descargar CSV para nómina");
    });

    it("interpolates named parameters including zero and preserves missing placeholders", () => {
      const es = createTranslator("es-MX");
      const en = createTranslator("en");

      expect(es.t("validation.minLength", { min: 8 })).toBe(
        "Debe tener al menos 8 caracteres"
      );
      expect(en.t("validation.invalidPin", { min: 4, max: 6 })).toBe(
        "PIN must be between 4 and 6 digits"
      );
      expect(es.t("onboarding.stepProgress", { current: 0, total: 4 })).toBe(
        "Paso 0 de 4"
      );
      expect(es.t("validation.minLength")).toBe("Debe tener al menos {min} caracteres");
      expect(es.t("validation.minLength", { min: "$&" })).toBe(
        "Debe tener al menos $& caracteres"
      );
    });

    it("safely falls back for unknown, non-leaf, and prototype keys", () => {
      const en = createTranslator("en");

      expect(en.t("nonexistent.key" as MessageKey)).toBe("nonexistent.key");
      expect(en.t("auth" as MessageKey)).toBe("auth");
      expect(en.t("auth.toString" as MessageKey)).toBe("auth.toString");
      expect(en.t("__proto__.polluted" as MessageKey)).toBe("__proto__.polluted");
    });

    it("falls back to es-MX when a key is missing from a secondary locale at runtime", async () => {
      vi.resetModules();
      vi.doMock("./locales/en", () => ({
        enMessages: {
          ...enMessages,
          auth: {
            ...enMessages.auth,
            login: undefined,
          },
        },
        enUsMessages: enMessages,
      }));

      const { createTranslator: createIsolatedTranslator } = await import("./translator");
      const en = createIsolatedTranslator("en-US");

      expect(en.t("auth.login")).toBe("Iniciar sesión");
    });
  });

  describe("formatters", () => {
    it("exposes expected currency and timezone defaults", () => {
      expect(DEFAULT_CURRENCY).toBe("MXN");
      expect(DEFAULT_TIMEZONE).toBe("America/Mexico_City");
    });

    it("formats integer cents in es-MX MXN and normalizes -0 to 0", () => {
      expect(formatCurrency(12500)).toBe("$125.00");
      expect(formatCurrency(0)).toBe("$0.00");
      expect(formatCurrency(-0)).toBe("$0.00");
      expect(formatCurrency(-12550)).toBe("-$125.50");
      expect(formatCurrency(12500, { maximumFractionDigits: 0 })).toBe("$125");
      expect(
        formatCurrency(12500, { locale: "en-US", currency: "USD" })
      ).toBe("$125.00");
    });

    it("formats numbers using locale conventions and normalizes -0", () => {
      expect(formatNumber(12345.6)).toBe("12,345.6");
      expect(formatNumber(-0)).toBe("0");
      expect(
        formatNumber(12.345, { locale: "en-US", maximumFractionDigits: 2 })
      ).toBe("12.35");
    });

    it("formats basis points into percentages", () => {
      expect(formatPercentFromBps(1600)).toBe("16%");
      expect(formatPercentFromBps(1600, { decimals: 1 })).toBe("16.0%");
      expect(formatPercentFromBps(825)).toBe("8.25%");
      expect(formatPercentFromBps(-0)).toBe("0%");
      expect(formatPercentFromBps(1600, { locale: "en-US", decimals: 2 })).toBe(
        "16.00%"
      );
    });

    it("formats dates, times, and datetimes deterministically in America/Mexico_City", () => {
      const sample = new Date("2026-06-15T18:30:00.000Z");

      expect(formatDate(sample)).toBe("15 jun 2026");
      expect(formatTime(sample)).toBe("12:30 p.m.");
      expect(formatDateTime(sample)).toBe("15 jun 2026, 12:30 p.m.");

      expect(formatDate("2026-06-15T18:30:00.000Z", { locale: "en-US" })).toBe(
        "Jun 15, 2026"
      );
      expect(
        formatTime(sample.getTime(), {
          locale: "en-US",
          timeZone: "America/Mexico_City",
        })
      ).toBe("12:30 PM");
      expect(
        formatTime(sample, { timeZone: "America/Cancun" })
      ).toBe("1:30 p.m.");
      expect(
        formatDate(sample, {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        })
      ).toBe("15/06/2026");

      expect(() => formatDate("not-a-date")).toThrow(RangeError);
    });
  });
});
