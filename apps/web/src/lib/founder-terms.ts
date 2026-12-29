/**
 * Published conditions of the founding partners programme. Each application stores the
 * version it accepted, so change the version whenever the meaning of a condition changes.
 */
export const FOUNDER_TERMS_VERSION = "2026-12-29";
export const FOUNDER_PLACES = 5;
export const INVITATION_VALID_DAYS = 14;

export interface FounderCondition {
  title: string;
  body: string;
}

export const FOUNDER_BENEFITS: readonly FounderCondition[] = [
  {
    title: "Tus primeros 60 días son gratis",
    body: "Se cuentan desde tu primera venta real en Dolphin, no desde que te inscribes, así que preparar tu menú no gasta días. No pedimos tarjeta y no se cobra nada en automático al terminar.",
  },
  {
    title: "Descuento de por vida",
    body: "Después de los 60 días pagas siempre menos que el precio normal. Es un porcentaje sobre el precio normal, así que también se aplica si ese precio cambia. Antes de tu primer pago te damos por escrito el precio, el porcentaje y lo que incluye el soporte, y tú decides si sigues.",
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
    title: "Sin internet funciona a medias",
    body: "Si se va la conexión puedes seguir tomando pedidos y cobrando, y se registra al volver. Mientras tanto no llegan pedidos a la pantalla de cocina ni se imprimen tickets, y debes dejar la pantalla abierta.",
  },
];

export const FOUNDER_COMMITMENTS: readonly FounderCondition[] = [
  {
    title: "Usarlo de verdad",
    body: "Trabaja con Dolphin en el servicio de tu restaurante, no solo para verlo.",
  },
  {
    title: "Contarnos todo",
    body: "Compártenos tus comentarios, quejas y errores, y platica con nosotros una vez por semana durante los 60 días.",
  },
];

export const FOUNDER_FINE_PRINT: readonly string[] = [
  "El descuento se conserva mientras tu cuenta siga activa y al corriente. Si cancelas y regresas después, pagas el precio normal.",
  "El descuento es para una sucursal del restaurante que se inscribió. No se puede pasar a otro negocio, y las sucursales que agregues pagan el precio normal.",
  "Puedes salirte cuando quieras, sin penalización. La información de tu restaurante es tuya y puedes pedirnos una copia.",
  "Enviar la solicitud no asegura un lugar. Revisamos cada una y te contactamos.",
];
