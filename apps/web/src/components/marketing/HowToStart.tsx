const STEPS = [
  {
    title: "Manda tu solicitud",
    body: "La revisamos y te contactamos para conocer tu restaurante.",
  },
  {
    title: "Cargamos tu menú contigo",
    body: "Se pega desde Excel o se captura con nombre y precio. Después van tus mesas y tu equipo.",
  },
  {
    title: "Abre caja y cobra",
    body: "Tus 60 días gratis empiezan con tu primera venta real, no antes.",
  },
] as const;

const DOUBTS = [
  {
    question: "¿Qué equipo necesito?",
    answer:
      "Una computadora, tableta o celular con navegador e internet. Si imprimes, tu impresora de tickets conectada a una computadora.",
  },
  {
    question: "¿Cuánto cuesta?",
    answer:
      "Los primeros 60 días son gratis y no pedimos tarjeta. Antes de tu primer pago te damos por escrito el precio y tu descuento de por vida, y tú decides si sigues.",
  },
  {
    question: "¿Ya factura?",
    answer:
      "Todavía no. La facturación CFDI 4.0 llegará después; mientras tanto, sigue facturando como lo haces hoy.",
  },
  {
    question: "¿Y si no me convence?",
    answer:
      "Te sales cuando quieras, sin penalización. La información de tu restaurante es tuya y puedes pedirnos una copia.",
  },
] as const;

const TITLE_CLASS =
  "text-2xl font-medium leading-tight tracking-[-0.02em] text-[var(--ink-primary)] text-balance sm:text-3xl";

/** What happens after pressing the button, and the doubts that stop people from pressing it. */
export function HowToStart() {
  return (
    <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
      <section aria-labelledby="empezar-titulo" className="flex flex-col gap-6">
        <h2 id="empezar-titulo" className={TITLE_CLASS}>
          Cómo se empieza
        </h2>
        <ol className="flex flex-col gap-6">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-4">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary-soft)] text-base font-semibold text-[var(--accent-primary)]"
              >
                {index + 1}
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="text-lg font-medium text-[var(--ink-primary)]">{step.title}</h3>
                <p className="text-base leading-relaxed text-[var(--ink-secondary)]">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="dudas-titulo" className="flex flex-col gap-6">
        <h2 id="dudas-titulo" className={TITLE_CLASS}>
          Antes de decidir
        </h2>
        <dl className="flex flex-col gap-5">
          {DOUBTS.map(({ question, answer }) => (
            <div key={question} className="flex flex-col gap-1">
              <dt className="text-lg font-medium text-[var(--ink-primary)]">{question}</dt>
              <dd className="text-base leading-relaxed text-[var(--ink-secondary)]">{answer}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
