export const kdsEsMx = {
  title: "Cocina KDS",
  stations: {
    all: "Todas las estaciones",
    kitchen: "Cocina",
    bar: "Barra",
    desserts: "Postres",
  },
  columns: {
    pending: "Por iniciar",
    inProgress: "En preparación",
    readyForPickup: "Listos sin recoger",
  },
  actions: {
    startPrep: "Iniciar preparación",
    markReady: "Marcar listo",
    recall: "Recuperar",
    callWaiter: "Llamar mesero",
    confirmAllergy: "Confirmar alergia",
    delivered: "Entregado",
  },
  allergy: {
    banner: "Alerta médica de alergia — requiere confirmación",
    confirmed: "Alergia confirmada por cocina",
    allergens: "Alérgenos: {allergens}",
  },
  shiftSummary: {
    title: "Resumen de turno",
    averageTime: "Tiempo promedio",
    onTime: "A tiempo",
    delayed: "Retrasados",
    completedTickets: "Comandas completadas",
    minutesValue: "{minutes} min",
  },
  history: {
    title: "Historial",
    subtitle: "Comandas recientes y entregas del turno",
    empty: "Aún no hay comandas completadas en este turno",
    completedAt: "Completado a las {time}",
    recalledBadge: "Recuperada",
  },
  audio: {
    label: "Audio y voz",
    soundEnabled: "Alertas sonoras activas",
    soundMuted: "Alertas sonoras silenciadas",
    ttsEnabled: "Lectura por voz (TTS) activa",
    ttsDisabled: "Lectura por voz (TTS) desactivada",
    toggleSound: "Alternar sonido",
    toggleTts: "Alternar lectura por voz",
  },
  wakeLock: {
    active: "Pantalla activa",
    inactive: "Pantalla sin bloqueo",
    unsupported: "Bloqueo de pantalla no compatible",
    tooltip: "Mantiene la pantalla encendida durante el servicio",
  },
  ticket: {
    tableLabel: "Mesa {table}",
    waiterLabel: "Mesero: {name}",
    itemsCount: "{count} platillos",
    emptyColumn: "Sin comandas en esta columna",
    notePrefix: "Nota: {note}",
  },
} as const;

export const waiterEsMx = {
  title: "Dolphin Meseros",
  tabs: {
    tables: "Mesas",
    readyToServe: "Listos para entregar",
    kitchenNotices: "Avisos a cocina",
  },
  actions: {
    openTable: "Abrir mesa",
    takeOrder: "Tomar orden",
    sendToKitchen: "Enviar a cocina",
    requestCheck: "Solicitar cuenta",
    pickupDishes: "Recoger platillos",
    notifyKitchen: "Avisar a cocina",
  },
  messages: {
    toKitchen: "Mensaje a cocina",
    placeholder: "Ej. Mesa 4 pide prisa en plato fuerte o sin cebolla...",
    send: "Enviar aviso",
    sent: "Aviso enviado a cocina",
    empty: "No hay avisos enviados a cocina",
    selectTable: "Selecciona una mesa",
    readyEmpty: "No hay platillos pendientes por recoger",
    readyForTable: "Listo para mesa {table}",
  },
  roleRestriction: {
    title: "Acceso exclusivo para meseros",
    description:
      "Esta vista está optimizada para meseros, capitanes y gerentes en piso. Cambia de usuario o solicita permisos si necesitas tomar órdenes.",
    switchUser: "Cambiar de empleado",
  },
} as const;

export const offlineEsMx = {
  states: {
    online: "En línea",
    offline: "Sin conexión",
    syncing: "Sincronizando",
    queued: "Pendientes en cola",
    syncConflict: "Conflicto de sincronización",
    sessionExpired: "Sesión expirada",
  },
  actions: {
    retryNow: "Reintentar ahora",
    dismiss: "Descartar",
  },
  details: {
    pendingCount: "{count} operaciones pendientes",
    conflictHint:
      "Un cambio local no coincide con el servidor. Revisa antes de reintentar.",
    sessionExpiredHint:
      "Inicia sesión nuevamente para reanudar la sincronización sin perder cambios.",
    offlineHint:
      "Los pedidos se guardan localmente y se enviarán al recuperar la conexión.",
  },
} as const;
