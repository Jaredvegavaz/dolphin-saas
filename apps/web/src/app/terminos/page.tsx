import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell } from "@/components/marketing/LegalPageShell";
import { getServerSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Términos y condiciones",
  description:
    "Términos y Condiciones de Uso de la plataforma SaaS dolphin para operación de restaurantes en México.",
};

export default async function TerminosPage() {
  const session = await getServerSession().catch(() => null);

  return (
    <LegalPageShell
      title="Términos y condiciones de uso"
      updatedAt="diciembre de 2026"
      lead="El presente instrumento regula el acceso y utilización de la plataforma SaaS dolphin para la gestión operativa de restaurantes en México y su tienda pública por sucursal."
      isAuthenticated={Boolean(session)}
    >
      <section aria-labelledby="term-objeto" className="flex flex-col gap-2">
        <h2
          id="term-objeto"
          className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          1. Objeto y aceptación del servicio
        </h2>
        <p>
          Al crear una organización en{" "}
          <Link
            href="/registro"
            className="spatial-focus-ring rounded-[var(--radius-control)] underline decoration-[var(--border-subtle)] underline-offset-4 hover:text-[var(--ink-primary)]"
          >
            registro de cuenta
          </Link>
          , iniciar sesión o utilizar los módulos operativos de dolphin, la
          persona física o moral usuaria acepta sujetarse íntegramente a estos
          Términos y Condiciones. Si celebras el registro en representación de
          una sociedad o grupo restaurantero, declaras contar con facultades
          suficientes para obligarla.
        </p>
        <p>
          La plataforma integra módulos de punto de venta, plano de mesas,
          pantalla de cocina, meseros y caja con respaldo local sin conexión,
          inventario, costeo de recetas, compras, tienda pública en línea, reloj
          checador y contabilidad operativa. El timbrado CFDI 4.0 se ofrecerá
          próximamente y hoy no forma parte del servicio.
        </p>
      </section>

      <section
        aria-labelledby="term-cuentas"
        className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-6"
      >
        <h2
          id="term-cuentas"
          className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          2. Operación multi-sucursal, roles y credenciales
        </h2>
        <p>
          Cada organización administradora puede configurar una o más
          sucursales con su respectiva zona fiscal aplicable en México,
          incluyendo tasa general de IVA al 16% o región fronteriza al 8%,
          horarios, impresoras y permisos de equipo.
        </p>
        <p>
          El titular de la organización es responsable de asignar
          adecuadamente los roles administrativos y operativos, proteger sus
          contraseñas y gestionar la vigencia o rotación de los PINs de acceso
          rápido empleados por meseros, cajeros y personal de cocina en tabletas
          compartidas.
        </p>
      </section>

      <section
        aria-labelledby="term-prueba"
        className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-6"
      >
        <h2
          id="term-prueba"
          className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          3. Programa de Socios Fundadores
        </h2>
        <p>
          Dolphin está en una etapa inicial y las cuentas se crean por
          invitación. Los restaurantes Socios Fundadores usan la plataforma sin
          costo durante 60 días contados desde su primera venta real, sin
          tarjeta y sin comisiones por pedido en su tienda pública. Después
          conservan para una sucursal un descuento, expresado en porcentaje,
          sobre el precio vigente mientras su cuenta siga activa y
          al corriente.
        </p>
        <p>
          Durante esta etapa el servicio puede presentar errores o
          interrupciones, por lo que el restaurante debe mantener un medio
          alterno para tomar pedidos y cobrar. Antes de cualquier cobro, dolphin
          comunicará por escrito el precio y el porcentaje de descuento, y cada
          restaurante decidirá si continúa o solicita una copia de su
          información. Las condiciones completas están en{" "}
          <Link
            href="/socios-fundadores"
            className="spatial-focus-ring rounded-[var(--radius-control)] underline decoration-[var(--border-subtle)] underline-offset-4 hover:text-[var(--ink-primary)]"
          >
            Socios Fundadores
          </Link>
          .
        </p>
      </section>

      <section
        aria-labelledby="term-sat"
        className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-6"
      >
        <h2
          id="term-sat"
          className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          4. Responsabilidad fiscal del emisor ante el SAT (CFDI 4.0)
        </h2>
        <p>
          dolphin todavía no emite ni cancela comprobantes fiscales. Mientras
          esta función no esté disponible, el restaurante debe facturar sus
          ventas por sus propios medios. Lo siguiente aplicará cuando se
          habilite.
        </p>
        <p>
          El restaurante o contribuyente dado de alta como emisor fiscal es el
          único responsable frente al Servicio de Administración Tributaria
          (SAT) y frente a sus clientes respecto a la veracidad, vigencia y
          exactitud de su RFC, Razón Social, Régimen Fiscal, Código Postal de
          expedición y Certificados de Sello Digital (archivos .cer, .key y su
          contraseña).
        </p>
        <p>
          Asimismo, corresponde exclusivamente al contribuyente emisor verificar
          la correcta configuración de claves de producto o servicio, tasas de
          IVA aplicables, emisión de Factura Global bajo RFC genérico
          XAXX010101000, pólizas contables generadas por el sistema y motivos de
          cancelación fiscal. dolphin actúa únicamente como herramienta
          tecnológica de registro y enlace con Proveedores Autorizados de
          Certificación (PAC), incluidos modos sandbox de prueba, sin prestar
          asesoría contable, jurídica o fiscal.
        </p>
      </section>

      <section
        aria-labelledby="term-offline"
        className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-6"
      >
        <h2
          id="term-offline"
          className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          5. Autoridad de precios, modo sin conexión e inventarios
        </h2>
        <p>
          El servidor de dolphin conserva la autoridad definitiva sobre
          precios, impuestos, descuentos autorizados y totales al cierre de
          cada venta o pedido en línea. Cuando las vistas de meseros o de caja
          operen sin conexión, las comandas y los cobros almacenados localmente
          en el dispositivo se registrarán al restablecer la red y quedarán
          sujetos a validación del servidor para evitar duplicidad o
          inconsistencias. Mientras no se registren, borrar los datos del
          navegador o perder el dispositivo implica perderlos.
        </p>
        <p>
          La precisión de las existencias en kardex, cálculo de costos de
          recetas, mermas y conteos físicos depende de la captura veraz y
          oportuna realizada por el personal autorizado de cada sucursal.
        </p>
      </section>

      <section
        aria-labelledby="term-disponibilidad"
        className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-6"
      >
        <h2
          id="term-disponibilidad"
          className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          6. Disponibilidad del servicio y propiedad de los datos
        </h2>
        <p>
          Los menús, catálogos, recetas, registros de venta e información
          operativa ingresados por cada organización pertenecen exclusivamente a
          dicha organización. dolphin realiza mantenimientos preventivos y
          respaldos operativos razonables, sin asumir responsabilidad por
          interrupciones derivadas de fallas eléctricas o de internet en el
          establecimiento, mantenimiento de proveedores externos de
          infraestructura o indisponibilidad temporal de servicios del SAT o
          de un PAC.
        </p>
      </section>

      <section
        aria-labelledby="term-cancelacion"
        className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-6"
      >
        <h2
          id="term-cancelacion"
          className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          7. Cancelación, suspensión y legislación aplicable
        </h2>
        <p>
          La organización titular puede dejar de utilizar la plataforma o
          solicitar la cancelación de su cuenta en cualquier momento, previa
          descarga de sus pólizas contables y exportaciones CSV de asistencia. dolphin podrá suspender o restringir accesos ante uso
          ilícito, automatización abusiva contra portales públicos o intentos de
          entrar a la información de otras cuentas.
        </p>
        <p>
          Estos términos se rigen por las leyes federales aplicables de los
          Estados Unidos Mexicanos. El tratamiento de datos personales se
          detalla en nuestro{" "}
          <Link
            href="/privacidad"
            className="spatial-focus-ring rounded-[var(--radius-control)] underline decoration-[var(--border-subtle)] underline-offset-4 hover:text-[var(--ink-primary)]"
          >
            Aviso de privacidad integral
          </Link>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
