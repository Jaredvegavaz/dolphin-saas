import type { Metadata } from "next";
import { LegalPageShell } from "@/components/marketing/LegalPageShell";
import {
  ContactWays,
  LegalLink,
  LegalList,
  LegalOwner,
  LegalSection,
} from "@/components/marketing/LegalSection";
import { CHANGE_NOTICE_DAYS, COPY_DAYS, ERASE_DAYS } from "@/lib/legal";
import { getServerSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Términos del servicio",
  description: "Las reglas para usar Dolphin: qué incluye, precio, cancelación, fallas y responsabilidades.",
};

export default async function TerminosPage() {
  const session = await getServerSession().catch(() => null);

  return (
    <LegalPageShell
      title="Términos del servicio"
      lead="Las reglas entre Dolphin y el restaurante que lo usa: qué incluye, cuánto cuesta, cómo cancelar y qué pasa si algo falla."
      isAuthenticated={Boolean(session)}
    >
      <LegalSection id="quien" title="1. Quiénes somos y cuándo aplican">
        <p>
          Dolphin es un sistema para restaurantes que ofrece una persona física en México. Estos
          términos son un contrato entre esa persona («nosotros») y el restaurante («tú»).
        </p>
        <LegalOwner />
        <p>
          Los aceptas al crear tu cuenta. Si la creas a nombre de un negocio, declaras que puedes
          contratar por él.
        </p>
      </LegalSection>

      <LegalSection id="incluye" title="2. Qué incluye y qué no">
        <p>
          Incluye mesas y pedidos, caja, pantalla de cocina, meseros, menú, inventario y recetas,
          compras, clientes, gastos, reloj checador, impresión y una página para que tus clientes pidan
          en línea.
        </p>
        <p>No incluye:</p>
        <LegalList>
          <li>
            Facturación CFDI. Todavía no está disponible: factura tus ventas por tu cuenta.
          </li>
          <li>Tabletas, impresoras, terminal de tarjetas ni internet.</li>
          <li>Cobro con tarjeta. Dolphin registra el pago, pero no recibe ni mueve tu dinero.</li>
          <li>Asesoría contable, fiscal, laboral o legal.</li>
        </LegalList>
      </LegalSection>

      <LegalSection id="nuevo" title="3. Dolphin es nuevo">
        <p>
          Puede tener errores o dejar de funcionar por momentos. Ten siempre a la mano otra forma de
          tomar pedidos y cobrar. Sin internet puedes seguir tomando pedidos y cobrando en el equipo,
          pero no llegan a la pantalla de cocina ni se imprimen. Se registran cuando vuelve la conexión:
          hasta entonces, no cierres la pantalla ni borres los datos del navegador.
        </p>
        <p>
          Si eres Socio Fundador, también aplican las{" "}
          <LegalLink href="/socios-fundadores">condiciones del programa</LegalLink>. Si algo se
          contradice, vale lo que más te convenga a ti.
        </p>
      </LegalSection>

      <LegalSection id="precio" title="4. Precio y pagos">
        <LegalList>
          <li>
            Antes de tu primer pago te damos por escrito el precio, si incluye IVA, qué cubre, cada
            cuándo se paga y en qué fecha. Tú decides si sigues.
          </li>
          <li>
            Hoy no hay cobros automáticos. Si los ofrecemos, te pediremos permiso expreso y te
            avisaremos al menos 5 días naturales antes de cada renovación, para que puedas cancelar sin
            penalización.
          </li>
          <li>
            Si cambia el precio, te avisamos con al menos {CHANGE_NOTICE_DAYS} días. No cambia lo que ya
            pagaste.
          </li>
          <li>Te damos factura de lo que nos pagues.</li>
          <li>
            Si se atrasa un pago, te avisamos. Pasados 10 días naturales desde ese aviso podemos
            suspender el acceso, sin borrar tu información. Se reactiva cuando te pones al corriente.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection id="cancelar" title="5. Cómo cancelar">
        <p>
          Cancela cuando quieras, sin plazo forzoso, sin penalización y sin dar explicaciones. Escríbenos{" "}
          <ContactWays /> desde el correo o teléfono de tu cuenta.
        </p>
        <LegalList>
          <li>La cancelación vale desde que la pides y ya no se genera ningún cobro nuevo.</li>
          <li>
            Si ya pagaste el mes, puedes usar Dolphin hasta que termine. No se devuelven los días que no
            uses, salvo lo que diga la ley.
          </li>
          <li>
            Si nosotros cerramos el servicio o tu cuenta sin que hayas incumplido, te avisamos con al
            menos {CHANGE_NOTICE_DAYS} días y te devolvemos lo que pagaste y no usaste.
          </li>
          <li>
            Tienes {COPY_DAYS} días desde la cancelación para pedir una copia de tu información. La
            borramos a más tardar a los {ERASE_DAYS} días.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection id="te-toca" title="6. Lo que te toca a ti">
        <LegalList>
          <li>
            Decidir quién entra, qué puede hacer, y cuidar las contraseñas y los PIN. Da de baja a quien
            deja de trabajar contigo.
          </li>
          <li>Revisar que tu menú, precios, impuestos, recetas y existencias estén bien.</li>
          <li>
            Cumplir tus obligaciones fiscales, laborales y sanitarias. El reloj checador y los reportes
            son una ayuda: revísalos antes de pagar o declarar.
          </li>
          <li>
            Confirmar las alergias directamente con tu cliente y tu cocina. El aviso en pantalla no
            sustituye esa revisión.
          </li>
          <li>
            Cumplir las reglas de datos personales de tus clientes y tu equipo, como se explica en el{" "}
            <LegalLink href="/datos-del-restaurante">acuerdo de datos del restaurante</LegalLink>.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection id="pedidos" title="7. Tu página de pedidos">
        <p>
          La venta es entre tú y tu cliente. Tú fijas precios, horarios y zonas de entrega, preparas,
          entregas, cobras y atiendes reclamaciones. Usa solo fotos, logotipos y textos que tengas
          derecho a usar; nos permites mostrarlos en Dolphin mientras tengas cuenta.
        </p>
      </LegalSection>

      <LegalSection id="uso" title="8. Usos que no se permiten">
        <p>
          No uses Dolphin para algo ilegal, para entrar a información de otros, para saturar o dañar el
          sistema, ni para copiarlo o revenderlo. Si pasa, podemos suspender la cuenta. Te avisamos antes
          y te damos oportunidad de corregirlo, salvo que esperar ponga en riesgo a otras personas.
        </p>
      </LegalSection>

      <LegalSection id="informacion" title="9. Tu información y nuestro sistema">
        <p>
          Tu menú, recetas, ventas, clientes y todo lo que captures son tuyos. Los usamos solo para darte
          el servicio y ayudarte. Puedes pedir una copia cuando quieras.
        </p>
        <p>
          Buscamos conservar copias de respaldo, pero no garantizamos que siempre se pueda recuperar
          todo. Guarda por tu cuenta los cortes y reportes que necesites para tu contabilidad.
        </p>
        <p>
          El sistema, su diseño y la marca Dolphin son nuestros. Si nos propones una mejora, podemos
          usarla sin pagarte por ella.
        </p>
      </LegalSection>

      <LegalSection id="responsabilidad" title="10. Hasta dónde respondemos">
        <p>
          Nos comprometemos a trabajar con cuidado, corregir las fallas con razonable rapidez y avisarte
          de las importantes. No prometemos que el sistema esté disponible todo el tiempo.
        </p>
        <LegalList>
          <li>
            No respondemos por lo que no depende de nosotros: tu internet, luz o equipo, los datos mal
            capturados, el mal uso de un PIN o las fallas de otras empresas que no podíamos evitar.
          </li>
          <li>
            Si te causamos un daño, respondemos hasta por el total que nos pagaste en los 12 meses
            anteriores. No cubrimos ventas o ganancias que dejaste de tener.
          </li>
          <li>
            Estos límites no aplican si actuamos con dolo o mala fe, ni quitan los derechos que la ley no
            permite limitar.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection id="cambios" title="11. Cambios a estos términos">
        <p>
          Te avisamos por correo o WhatsApp con al menos {CHANGE_NOTICE_DAYS} días. Si no estás de acuerdo,
          puedes cancelar antes de que entren en vigor y te devolvemos lo que pagaste y no usaste. Un
          cambio no afecta lo que pasó antes.
        </p>
      </LegalSection>

      <LegalSection id="desacuerdos" title="12. Si no estamos de acuerdo">
        <p>
          Escríbenos <ContactWays /> y buscamos primero una solución. Aplican las leyes de México. Si no
          llegamos a un acuerdo, puedes acudir a la Profeco cuando la ley te dé ese derecho, o a los
          tribunales competentes.
        </p>
        <p>
          Si una parte de estos términos no fuera válida, lo demás sigue vigente. Consulta también el{" "}
          <LegalLink href="/privacidad">aviso de privacidad</LegalLink>.
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
