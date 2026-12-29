interface OwnerQuestion {
  question: string;
  answer: string;
}

/** What Dolphin does today, said as what an owner wants to know. Nothing planned goes here. */
const QUESTIONS: readonly OwnerQuestion[] = [
  {
    question: "¿Cuánto vendí y cuánto me quedó?",
    answer:
      "La venta de hoy contra la semana pasada, por hora y por sucursal, y tu ganancia ya sin impuestos ni costo de los platillos.",
  },
  {
    question: "¿Cuadra la caja?",
    answer:
      "En cada corte ves lo que debe haber, lo que hay y la diferencia. También se compara con lo que dice tu terminal de tarjetas.",
  },
  {
    question: "¿Quién canceló o descontó?",
    answer:
      "Cada cancelación, descuento y devolución queda con nombre, hora y motivo. Tú decides cuándo hace falta el PIN de un gerente.",
  },
  {
    question: "¿Por qué tarda ese platillo?",
    answer:
      "Cada cocina ve solo lo suyo, en pantalla o en papel, con los minutos que lleva. Queda escrito quién lo preparó y cuándo salió.",
  },
  {
    question: "¿Cuánto me cuesta cada platillo?",
    answer:
      "Con tus recetas, el inventario baja al vender. Ves el costo de cada plato, lo que se está acabando y qué falta comprar.",
  },
  {
    question: "¿Y si se va el internet?",
    answer:
      "Los meseros siguen tomando pedidos y la caja sigue cobrando; se registra al volver. Mientras tanto no llegan pedidos a la pantalla de cocina ni salen tickets.",
  },
];

const ALSO_INCLUDED =
  "También incluye tienda en línea con pedidos por QR desde la mesa, reloj checador con PIN, clientes con puntos y cupones, y control de gastos.";

export function OwnerQuestions() {
  return (
    <section
      id="que-hace"
      aria-labelledby="que-hace-titulo"
      className="flex scroll-mt-24 flex-col gap-8"
    >
      <h2
        id="que-hace-titulo"
        className="max-w-2xl text-3xl font-medium leading-tight tracking-[-0.02em] text-[var(--ink-primary)] text-balance sm:text-4xl"
      >
        Las preguntas que te haces al cerrar, contestadas
      </h2>
      <dl className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {QUESTIONS.map(({ question, answer }) => (
          <div
            key={question}
            className="flex min-w-0 flex-col gap-2.5 border-t border-[var(--border-subtle)] pt-5"
          >
            <dt className="text-lg font-medium leading-snug text-[var(--ink-primary)]">
              {question}
            </dt>
            <dd className="text-base leading-relaxed text-[var(--ink-secondary)]">{answer}</dd>
          </div>
        ))}
      </dl>
      <p className="max-w-[65ch] text-base leading-relaxed text-[var(--ink-secondary)]">
        {ALSO_INCLUDED}
      </p>
    </section>
  );
}
