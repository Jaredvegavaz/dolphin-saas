import type { Metadata } from "next";
import { LegalPageShell } from "@/components/marketing/LegalPageShell";
import {
  ContactWays,
  LegalLink,
  LegalList,
  LegalOwner,
  LegalSection,
  LegalSubtitle,
} from "@/components/marketing/LegalSection";
import { COPY_DAYS, ERASE_DAYS, SERVICE_PROVIDERS } from "@/lib/legal";
import { getServerSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Aviso de privacidad",
  description: "Qué datos personales trata Dolphin, para qué, y cómo pedir que se corrijan o borren.",
};

export default async function PrivacidadPage() {
  const session = await getServerSession().catch(() => null);

  return (
    <LegalPageShell
      title="Aviso de privacidad"
      lead="Qué datos personales trata Dolphin, para qué los usa y cómo puedes consultarlos, corregirlos o pedir que se borren. Se basa en la Ley Federal de Protección de Datos Personales en Posesión de los Particulares."
      isAuthenticated={Boolean(session)}
    >
      <LegalSection id="quien" title="1. Quién responde por tus datos">
        <p>
          Dolphin es un sistema para restaurantes que ofrece una persona física en México. Es la
          responsable de los datos descritos en la sección 2 y quien atiende las solicitudes sobre
          datos personales.
        </p>
        <LegalOwner />
        <p>
          <strong className="font-medium text-[var(--ink-primary)]">
            ¿Trabajas en un restaurante que usa Dolphin, o pediste comida en uno?
          </strong>{" "}
          El responsable de esos datos es el restaurante. Dolphin solo los guarda por encargo suyo.
          Lee la sección 3.
        </p>
      </LegalSection>

      <LegalSection id="datos" title="2. Datos que tratamos como responsables">
        <LegalList>
          <li>
            <strong className="font-medium">Si solicitas ser Socio Fundador:</strong> tu nombre,
            WhatsApp, correo, ciudad, restaurante, número de sucursales y lo que escribas en la
            solicitud.
          </li>
          <li>
            <strong className="font-medium">Si tienes cuenta para administrar un restaurante:</strong>{" "}
            tu nombre, correo, contraseña (guardada de forma que no se puede leer) y los restaurantes
            y sucursales a los que tienes acceso.
          </li>
          <li>
            <strong className="font-medium">Datos del negocio:</strong> nombre, dirección, teléfono y,
            si los capturas, RFC, razón social y régimen fiscal.
          </li>
          <li>
            <strong className="font-medium">Cuando entras a tu cuenta:</strong> fecha, dirección IP y
            tipo de navegador, para cuidar tu acceso.
          </li>
          <li>
            <strong className="font-medium">Cuando nos escribes o nos pagas:</strong> tus mensajes y
            los datos necesarios para registrar el pago y facturarte.
          </li>
        </LegalList>
        <p>
          No te pedimos datos sensibles, como los de salud, religión o preferencia sexual. No nos los
          mandes.
        </p>
      </LegalSection>

      <LegalSection id="restaurantes" title="3. Datos que guardamos por encargo de cada restaurante">
        <p>
          Cada restaurante decide qué captura y para qué lo usa. En Dolphin puede guardar:
        </p>
        <LegalList>
          <li>
            <strong className="font-medium">De su equipo:</strong> nombre, correo, teléfono, puesto,
            PIN protegido, pago por hora, turnos, entradas y salidas, y lo que cada persona hace en
            el sistema, como cobros, cancelaciones y platillos.
          </li>
          <li>
            <strong className="font-medium">De sus clientes:</strong> nombre, teléfono, correo,
            dirección de entrega, cumpleaños, pedidos, consumo, puntos, notas y, si más adelante se
            habilita la facturación, sus datos fiscales.
          </li>
          <li>
            <strong className="font-medium">De sus proveedores:</strong> nombre, teléfono, correo y
            compras.
          </li>
          <li>
            <strong className="font-medium">Alergias:</strong> un pedido puede llevar una alergia para
            avisar a la cocina. Es un dato de salud y la ley lo considera sensible. Se usa solo para
            preparar ese pedido con cuidado.
          </li>
        </LegalList>
        <p>
          Para consultar, corregir o borrar esos datos, acude primero al restaurante. Si nos escribes
          a nosotros, te decimos cómo dirigirte a él y le ayudamos a atenderte. Las reglas están en el{" "}
          <LegalLink href="/datos-del-restaurante">acuerdo de datos del restaurante</LegalLink>.
        </p>
      </LegalSection>

      <LegalSection id="para-que" title="4. Para qué usamos tus datos">
        <LegalSubtitle>Necesario para darte el servicio</LegalSubtitle>
        <LegalList>
          <li>Revisar tu solicitud, contactarte y crear tu cuenta.</li>
          <li>Dejarte entrar, proteger tu acceso y detectar usos indebidos.</li>
          <li>Hacer funcionar el sistema, darte ayuda y corregir errores.</li>
          <li>Cobrarte, facturarte y cumplir obligaciones legales.</li>
          <li>Avisarte de fallas, cambios de precio y cambios en estos textos.</li>
        </LegalList>
        <LegalSubtitle>Opcional: necesita tu consentimiento</LegalSubtitle>
        <LegalList>
          <li>Contarte novedades de Dolphin.</li>
          <li>Pedirte tu opinión fuera del programa de Socios Fundadores.</li>
        </LegalList>
        <p>
          Si no quieres los usos opcionales, dilo desde ahora o en cualquier momento: escríbenos{" "}
          <ContactWays /> con la palabra «No». Eso no afecta tu cuenta ni tu solicitud.
        </p>
        <p>
          No vendemos tus datos, no hacemos publicidad con ellos y ningún programa toma por sí solo
          decisiones sobre ti.
        </p>
      </LegalSection>

      <LegalSection id="con-quien" title="5. Con quién se comparten">
        <p>
          Usamos empresas que trabajan para nosotros y solo pueden tratar los datos para dar su
          servicio. Pueden tener sus equipos fuera de México, por ejemplo en Estados Unidos:
        </p>
        <LegalList>
          {SERVICE_PROVIDERS.map((provider) => (
            <li key={provider.name}>
              {provider.name}: {provider.purpose}.
            </li>
          ))}
        </LegalList>
        <p>
          Si hablamos por WhatsApp, la conversación también pasa por ese servicio, con sus propias
          reglas.
        </p>
        <p>
          Fuera de eso, solo entregamos datos a otra persona si tú lo autorizas o en los casos que la
          ley permite sin consentimiento, como una orden de autoridad. Si algún día hiciera falta una
          transferencia que sí lo requiera, te lo pediremos antes y podrás negarte.
        </p>
      </LegalSection>

      <LegalSection id="cookies" title="6. Cookies y datos en tu equipo">
        <p>
          Solo usamos las necesarias para que el sistema funcione: mantener tu sesión, recordar quién
          está operando y para qué se usa el equipo, y guardar tu tema claro u oscuro. Si se va el
          internet, los pedidos y cobros pendientes se quedan en el equipo hasta que vuelve.
        </p>
        <p>
          No hay publicidad ni rastreadores de otras empresas. Puedes borrar o bloquear las cookies en
          tu navegador, pero no podrás entrar a tu cuenta, y si borras los datos del sitio pierdes lo
          que no se haya registrado.
        </p>
      </LegalSection>

      <LegalSection id="cuanto" title="7. Cuánto tiempo y cómo los cuidamos">
        <LegalList>
          <li>Los datos de tu cuenta se guardan mientras la uses.</li>
          <li>
            Si cancelas, tienes {COPY_DAYS} días para pedir tu copia. Borramos los datos a más tardar{" "}
            {ERASE_DAYS} días después de la cancelación.
          </li>
          <li>
            Una solicitud que no termina en cuenta se borra cuando ya no hace falta para darle
            seguimiento, o antes si lo pides.
          </li>
          <li>
            Podemos conservar, sin usarlo para nada más, lo que la ley obligue a guardar o haga falta
            para responder a una reclamación.
          </li>
        </LegalList>
        <p>
          La conexión va cifrada, cada restaurante ve solo su información, el acceso depende del puesto
          y las contraseñas y los PIN no se pueden leer. Ningún sistema es infalible: si una falla de
          seguridad afecta tus derechos de forma importante, te avisamos de inmediato.
        </p>
      </LegalSection>

      <LegalSection id="derechos" title="8. Tus derechos y cómo usarlos">
        <p>
          Puedes pedir una copia de tus datos (acceso), corregirlos (rectificación), que se borren
          (cancelación) o que dejemos de usarlos para algo (oposición). También puedes retirar tu
          consentimiento o pedir que limitemos su uso. Es gratis.
        </p>
        <p>
          Escríbenos <ContactWays /> con:
        </p>
        <LegalList>
          <li>Tu nombre y un medio para contestarte.</li>
          <li>
            Un documento que acredite tu identidad, o la de quien te representa. Puedes tapar lo que no
            haga falta.
          </li>
          <li>Qué datos son y qué quieres que hagamos. Si es una corrección, cuál es el dato bueno.</li>
        </LegalList>
        <p>
          Te contestamos en un máximo de 20 días hábiles y, si procede, lo hacemos dentro de los 15 días
          hábiles siguientes. La ley permite ampliar cada plazo una sola vez si hay motivo. Si no
          procede, te explicamos por qué.
        </p>
        <p>
          Si no te contestamos o no estás de acuerdo, puedes acudir a la Secretaría Anticorrupción y
          Buen Gobierno. Tienes 15 días hábiles desde que recibes nuestra respuesta.
        </p>
      </LegalSection>

      <LegalSection id="cambios" title="9. Cambios a este aviso">
        <p>
          Publicamos los cambios en esta página, con su fecha. Si cambia para qué usamos tus datos, te
          avisamos por correo o WhatsApp y, cuando la ley lo pida, te volvemos a pedir consentimiento.
        </p>
        <p>
          Consulta también los <LegalLink href="/terminos">términos del servicio</LegalLink>.
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
