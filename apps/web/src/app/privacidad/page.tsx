import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell } from "@/components/marketing/LegalPageShell";
import { getServerSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Aviso de privacidad",
  description:
    "Aviso de Privacidad Integral conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP).",
};

export default async function PrivacidadPage() {
  const session = await getServerSession().catch(() => null);

  return (
    <LegalPageShell
      title="Aviso de privacidad integral"
      updatedAt="diciembre de 2026"
      lead="Este documento describe cómo dolphin trata y resguarda los datos personales recabados a través de su plataforma para restaurantes en México, conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP) y su Reglamento."
      isAuthenticated={Boolean(session)}
    >
      <section aria-labelledby="priv-responsable" className="flex flex-col gap-2">
        <h2
          id="priv-responsable"
          className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          1. Identidad y alcance del responsable
        </h2>
        <p>
          La plataforma tecnológica dolphin es responsable del tratamiento de
          los datos personales que recaba directamente de las personas titulares
          de cuentas administrativas y representantes de establecimientos de
          alimentos y bebidas en los Estados Unidos Mexicanos.
        </p>
        <p>
          Cuando cada restaurante utiliza la plataforma para registrar órdenes,
          horarios de su personal, pedidos en su tienda pública o comprobantes
          fiscales para sus comensales, dicho establecimiento actúa como
          responsable directo frente a sus clientes y colaboradores respecto a
          las finalidades propias de su operación comercial, mientras que dolphin
          trata dicha información como encargado y proveedor de infraestructura.
        </p>
      </section>

      <section
        aria-labelledby="priv-datos"
        className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-6"
      >
        <h2
          id="priv-datos"
          className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          2. Datos personales que se recaban
        </h2>
        <p>
          Según el perfil de uso dentro de la plataforma, pueden recabarse las
          siguientes categorías de datos:
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Datos de identificación y acceso de administradores: nombre completo,
            correo electrónico, contraseña cifrada y configuración de
            organización y sucursales.
          </li>
          <li>
            Datos de quienes solicitan ser Socios Fundadores: nombre, restaurante,
            ciudad, teléfono, correo electrónico y lo que escriban en su
            solicitud, usados para revisarla y contactarles.
          </li>
          <li>
            Datos laborales y operativos de colaboradores: nombre, puesto o
            estación de trabajo, PIN de acceso rápido protegido mediante hash
            Argon2, y registros de entrada, salida y descansos en el reloj
            checador.
          </li>
          <li>
            Datos fiscales y de facturación CFDI 4.0: Registro Federal de
            Contribuyentes (RFC), razón social, código postal fiscal, régimen
            fiscal, uso de CFDI, certificados de sello digital (CSD) del emisor
            y correo electrónico para entrega de archivos XML y PDF.
          </li>
          <li>
            Datos de comensales y clientes en tienda pública y portal de
            autofacturación: nombre, teléfono de contacto, dirección y código
            postal de entrega cuando se solicita servicio a domicilio, así como
            historial de consumo o puntos de lealtad cuando el restaurante lo
            habilita.
          </li>
        </ul>
        <p>
          dolphin no solicita ni almacena datos personales sensibles de salud o
          expedientes clínicos; únicamente permite registrar indicaciones
          operativas de alergias alimentarias asociadas a una comanda con el
          propósito preventivo de alertar a cocina.
        </p>
      </section>

      <section
        aria-labelledby="priv-finalidades"
        className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-6"
      >
        <h2
          id="priv-finalidades"
          className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          3. Finalidades del tratamiento
        </h2>
        <p className="font-medium text-[var(--ink-primary)]">
          Finalidades primarias (necesarias para prestar el servicio):
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Crear y autenticar cuentas de usuario, sesiones de trabajo y cambio
            de operador en mostrador mediante PIN.
          </li>
          <li>
            Ejecutar operaciones de punto de venta, plano de mesas, comandas en
            cocina KDS, inventario, escandallos, compras y caja.
          </li>
          <li>
            Cuando la función esté disponible, generar, timbrar, consultar y
            cancelar comprobantes fiscales digitales por internet (CFDI 4.0) y
            gestionar el portal público de autofacturación.
          </li>
          <li>
            Procesar pedidos realizados en la tienda en línea del restaurante y
            calcular zonas de entrega o mesas por código QR.
          </li>
          <li>
            Registrar asistencias laborales para validación de turnos y
            exportación de reportes en formato CSV hacia nómina.
          </li>
        </ul>
        <p className="pt-2 font-medium text-[var(--ink-primary)]">
          Finalidades secundarias:
        </p>
        <p>
          De forma adicional, la plataforma podrá utilizar registros técnicos
          disociados para diagnosticar estabilidad, corregir errores y mejorar
          flujos de operación, así como enviar avisos informativos sobre
          cambios relevantes del servicio. Si no deseas que tus datos se traten
          para finalidades secundarias, puedes manifestar tu negativa mediante
          el procedimiento de derechos ARCO descrito en este aviso.
        </p>
      </section>

      <section
        aria-labelledby="priv-transferencias"
        className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-6"
      >
        <h2
          id="priv-transferencias"
          className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          4. Transferencias y encargados de tratamiento
        </h2>
        <p>
          dolphin no comercializa ni cede bases de datos personales a terceros.
          Únicamente realiza las transferencias estrictamente indispensables
          para cumplir obligaciones fiscales o ejecutar el servicio solicitado,
          incluyendo el envío de información de timbrado y cancelación ante
          Proveedores Autorizados de Certificación (PAC) y el Servicio de
          Administración Tributaria (SAT), así como el resguardo en proveedores
          de infraestructura en la nube sujetos a confidencialidad.
        </p>
      </section>

      <section
        aria-labelledby="priv-seguridad"
        className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-6"
      >
        <h2
          id="priv-seguridad"
          className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          5. Seguridad, aislamiento y almacenamiento local
        </h2>
        <p>
          Cada organización opera bajo aislamiento lógico multi-inquilino en
          base de datos mediante políticas de Row Level Security (RLS), control
          de acceso por roles, cifrado de comunicaciones en tránsito y hashing
          criptográfico Argon2 para PINs de operadores.
        </p>
        <p>
          El sitio utiliza cookies técnicas indispensables para mantener la
          sesión autenticada, recordar la preferencia visual de tema claro u
          oscuro, y almacenamiento local en navegador (IndexedDB) en la vista de
          meseros para resguardar comandas temporalmente ante pérdida de red. No
          empleamos cookies publicitarias ni rastreadores de terceros.
        </p>
      </section>

      <section
        aria-labelledby="priv-arco"
        className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-6"
      >
        <h2
          id="priv-arco"
          className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          6. Derechos ARCO, revocación y conservación
        </h2>
        <p>
          Como titular de datos personales, tienes derecho a conocer qué datos
          tratamos, para qué los utilizamos y las condiciones de uso (Acceso),
          solicitar la corrección de información inexacta o incompleta
          (Rectificación), pedir la eliminación cuando consideres que no se
          trata conforme a la ley (Cancelación) u oponerte a su tratamiento para
          fines específicos (Oposición), así como revocar tu consentimiento.
        </p>
        <p>
          Para ejercer derechos ARCO sobre datos vinculados a un consumo o
          relación laboral con un restaurante específico, debes dirigirte en
          primera instancia al establecimiento correspondiente como responsable
          directo. Para cuentas administrativas gestionadas directamente en
          dolphin, puedes presentar solicitud indicando tu nombre completo,
          correo asociado a la cuenta, copia de identificación oficial o
          acreditación de representación legal y la descripción precisa del
          derecho que deseas ejercer desde los controles de configuración de tu
          organización o canal de soporte de tu cuenta.
        </p>
        <p>
          Conforme a la LFPDPPP, toda solicitud recibirá respuesta en un plazo
          máximo de veinte días hábiles contados desde su recepción y, de
          resultar procedente, se hará efectiva dentro de los quince días
          hábiles siguientes. Los datos fiscales y comprobantes CFDI 4.0 se
          conservarán durante los plazos legales establecidos por el Código
          Fiscal de la Federación.
        </p>
      </section>

      <section
        aria-labelledby="priv-cambios"
        className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-6"
      >
        <h2
          id="priv-cambios"
          className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          7. Cambios al aviso de privacidad
        </h2>
        <p>
          Cualquier modificación normativa o funcional a este Aviso de
          Privacidad Integral será publicada directamente en esta ruta pública y
          reflejará su fecha de actualización vigente. Consulta también nuestros{" "}
          <Link
            href="/terminos"
            className="spatial-focus-ring rounded-[var(--radius-control)] underline decoration-[var(--border-subtle)] underline-offset-4 hover:text-[var(--ink-primary)]"
          >
            Términos y condiciones de uso
          </Link>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
