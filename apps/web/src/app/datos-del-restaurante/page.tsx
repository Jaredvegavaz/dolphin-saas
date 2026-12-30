import type { Metadata } from "next";
import { LegalPageShell } from "@/components/marketing/LegalPageShell";
import {
  ContactWays,
  LegalLink,
  LegalList,
  LegalOwner,
  LegalSection,
} from "@/components/marketing/LegalSection";
import {
  CHANGE_NOTICE_DAYS,
  COPY_DAYS,
  ERASE_DAYS,
  SERVICE_PROVIDERS,
} from "@/lib/legal";
import { getServerSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Acuerdo de datos del restaurante",
  description:
    "Cómo cuida Dolphin los datos de los clientes y del equipo de cada restaurante, y qué le toca al restaurante.",
};

export default async function RestaurantDataAgreementPage() {
  const session = await getServerSession().catch(() => null);

  return (
    <LegalPageShell
      title="Acuerdo de datos del restaurante"
      lead="Los datos de tus clientes, tu equipo y tus proveedores son responsabilidad de tu restaurante. Dolphin los guarda por encargo tuyo. Aquí está lo que nos toca a cada quien."
      isAuthenticated={Boolean(session)}
    >
      <LegalSection id="partes" title="1. Quién es quién">
        <p>
          Tu restaurante es el <em>responsable</em>: decide qué datos pide y para qué. Dolphin es el{" "}
          <em>encargado</em>: los trata por cuenta tuya. Este acuerdo forma parte de los{" "}
          <LegalLink href="/terminos">términos del servicio</LegalLink> y lo aceptas al crear tu cuenta.
        </p>
        <LegalOwner />
      </LegalSection>

      <LegalSection id="alcance" title="2. Qué datos y para qué">
        <p>
          Los que tú, tu equipo o tus clientes capturen: nombre, teléfono, correo, dirección de entrega,
          cumpleaños, consumo, puntos y notas de clientes; nombre, contacto, puesto, pago por hora, turnos
          y actividad de tu equipo; y contacto y compras de proveedores. Un pedido puede llevar una
          alergia, que es un dato sensible.
        </p>
        <p>
          Los tratamos solo para que Dolphin funcione en tu restaurante, para ayudarte cuando lo pidas y
          para corregir fallas, mientras tengas cuenta.
        </p>
      </LegalSection>

      <LegalSection id="nos-toca" title="3. Lo que nos toca a nosotros">
        <LegalList>
          <li>Seguir tus instrucciones y no usar esos datos para nada nuestro.</li>
          <li>No venderlos, ni quedarnos con ellos, ni contactar a tus clientes por nuestra cuenta.</li>
          <li>
            Mantenerlos en secreto, también después de que canceles. Quien nos ayude tendrá la misma
            obligación.
          </li>
          <li>
            Protegerlos con conexión cifrada, información separada por restaurante, permisos según el
            puesto y contraseñas y PIN que no se pueden leer.
          </li>
          <li>
            Avisarte sin demora si alguien entra, copia, cambia o borra esos datos sin permiso, con lo que
            sepamos, para que puedas avisar a las personas afectadas.
          </li>
          <li>Ayudarte cuando alguien pida consultar, corregir o borrar sus datos.</li>
          <li>
            Entregarlos a una autoridad solo si lo pide de forma legal, y avisarte si la ley nos lo permite.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection id="empresas" title="4. Empresas que nos ayudan">
        <p>
          Nos autorizas a usar estas empresas, que pueden tener sus equipos fuera de México, por ejemplo en
          Estados Unidos:
        </p>
        <LegalList>
          {SERVICE_PROVIDERS.map((provider) => (
            <li key={provider.name}>
              {provider.name}: {provider.purpose}.
            </li>
          ))}
        </LegalList>
        <p>
          Si agregamos o cambiamos una, actualizamos esta lista y te avisamos con al menos{" "}
          {CHANGE_NOTICE_DAYS} días, salvo una urgencia para mantener el servicio o proteger los datos. Si no
          estás de acuerdo, puedes cancelar sin penalización.
        </p>
      </LegalSection>

      <LegalSection id="te-toca" title="5. Lo que te toca a ti">
        <LegalList>
          <li>
            Dar tu propio aviso de privacidad a clientes, equipo y proveedores, y pedir permiso cuando haga
            falta.
          </li>
          <li>Capturar solo lo necesario y mantenerlo correcto.</li>
          <li>
            Mandar promociones solo a quien las aceptó. Dolphin tiene una casilla para registrarlo en cada
            cliente.
          </li>
          <li>
            Apuntar alergias solo en el pedido, para la cocina, con el permiso de la persona. No las guardes
            en las notas del cliente.
          </li>
          <li>Contestar a quien te pida consultar, corregir o borrar sus datos.</li>
        </LegalList>
        <p>
          Tu página de pedidos ya incluye un aviso de privacidad básico con el nombre, la dirección y el
          teléfono que tienes en Ajustes. Mantenlos completos y revisa que el texto describa lo que haces: si
          usas los datos para algo más, necesitas tu propio aviso.
        </p>
      </LegalSection>

      <LegalSection id="equipo" title="6. Texto que puedes usar con tu equipo">
        <p>Complétalo con tus datos, entrégalo antes de dar de alta a cada persona y guarda una copia firmada:</p>
        <blockquote className="flex flex-col gap-3 rounded-[var(--radius-control)] bg-[var(--surface-subtle)] p-4">
          <p>
            [Nombre o razón social], con domicilio en [dirección], usa tu nombre, teléfono, correo, puesto,
            pago por hora, turnos, entradas y salidas, y tu actividad en el sistema del restaurante para
            organizar el trabajo, calcular tu pago, cuidar la caja y cumplir obligaciones laborales y
            fiscales.
          </p>
          <p>
            Estos datos se guardan en Dolphin, un sistema contratado por el restaurante. No los usamos para
            publicidad. Para consultarlos, corregirlos, pedir que se borren, oponerte a un uso, limitarlo o
            retirar tu consentimiento, escribe a [correo o teléfono]. Si este aviso cambia, te lo
            entregaremos de nuevo.
          </p>
          <p>Acepto el uso de mis datos de pago para estos fines. Nombre, fecha y firma: [            ]</p>
        </blockquote>
      </LegalSection>

      <LegalSection id="final" title="7. Cuando cancelas">
        <p>
          Tienes {COPY_DAYS} días para pedir una copia de tu información. La borramos a más tardar{" "}
          {ERASE_DAYS} días después de la cancelación, salvo lo que la ley obligue a conservar. Si la quieres
          borrar antes, escríbenos <ContactWays />.
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
