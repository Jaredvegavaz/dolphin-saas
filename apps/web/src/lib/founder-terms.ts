/**
 * Published conditions of the founding partners programme. Each application stores the
 * version it accepted, so change the version whenever the meaning of a condition changes.
 */
export const FOUNDER_TERMS_VERSION = "2026-12-25";
export const FOUNDER_PLACES = 5;
export const INVITATION_VALID_DAYS = 14;

export interface FounderCondition {
  title: string;
  body: string;
}

export const FOUNDER_BENEFITS: readonly FounderCondition[] = [
  {
    title: "Tu primer mes es gratis",
    body: "Son 30 días sin costo desde el día que empieces a usar Dolphin en tu restaurante. No pedimos tarjeta y no se cobra nada en automático al terminar.",
  },
  {
    title: "Descuento de por vida",
    body: "Después del mes gratis pagas siempre menos que el precio normal. Es un porcentaje, así que también se aplica si el precio cambia en el futuro. Te damos el precio y el porcentaje por escrito antes de tu primer pago, y tú decides si sigues.",
  },
  {
    title: "Te ayudamos a empezar",
    body: "Te acompañamos a cargar tu menú, tus mesas y a tu equipo. Lo que nos pidas y nos reportes define qué arreglamos primero.",
  },
];

export const FOUNDER_WARNINGS: readonly FounderCondition[] = [
  {
    title: "Dolphin puede fallar",
    body: "Es un sistema nuevo y es muy probable que encuentres errores o que en algún momento deje de funcionar. Mantén a la mano tu forma actual de tomar pedidos y cobrar.",
  },
  {
    title: "Todavía no factura",
    body: "La facturación CFDI 4.0 llegará después. Mientras tanto, sigue facturando como lo haces hoy.",
  },
  {
    title: "Para cobrar necesitas internet",
    body: "Si se va la conexión no podrás cobrar en Dolphin hasta que regrese.",
  },
];

export const FOUNDER_COMMITMENTS: readonly FounderCondition[] = [
  {
    title: "Usarlo de verdad",
    body: "Trabaja con Dolphin en el servicio de tu restaurante, no solo para verlo.",
  },
  {
    title: "Contarnos todo",
    body: "Compártenos tus comentarios, quejas y errores, y platica con nosotros una vez por semana durante el primer mes.",
  },
];

export const FOUNDER_FINE_PRINT: readonly string[] = [
  "El descuento se conserva mientras tu cuenta siga activa y al corriente. Si cancelas y regresas después, pagas el precio normal.",
  "El descuento es para el restaurante que se inscribió y no se puede pasar a otro negocio.",
  "Puedes salirte cuando quieras, sin penalización. La información de tu restaurante es tuya y puedes pedirnos una copia.",
  "Enviar la solicitud no asegura un lugar. Revisamos cada una y te contactamos.",
];
