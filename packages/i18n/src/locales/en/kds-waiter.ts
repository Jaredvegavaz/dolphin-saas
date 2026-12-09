import type { Messages } from "../../types";

export const kdsEn: Messages["kds"] = {
  title: "Kitchen KDS",
  stations: {
    all: "All stations",
    kitchen: "Kitchen",
    bar: "Bar",
    desserts: "Desserts",
  },
  columns: {
    pending: "To start",
    inProgress: "In preparation",
    readyForPickup: "Ready for pickup",
  },
  actions: {
    startPrep: "Start prep",
    markReady: "Mark ready",
    recall: "Recall",
    callWaiter: "Call waiter",
    confirmAllergy: "Confirm allergy",
    delivered: "Delivered",
  },
  allergy: {
    banner: "Medical allergy alert — confirmation required",
    confirmed: "Allergy confirmed by kitchen",
    allergens: "Allergens: {allergens}",
  },
  shiftSummary: {
    title: "Shift summary",
    averageTime: "Average time",
    onTime: "On time",
    delayed: "Delayed",
    completedTickets: "Completed tickets",
    minutesValue: "{minutes} min",
  },
  history: {
    title: "History",
    subtitle: "Recent tickets and shift deliveries",
    empty: "No completed tickets in this shift yet",
    completedAt: "Completed at {time}",
    recalledBadge: "Recalled",
  },
  audio: {
    label: "Audio & speech",
    soundEnabled: "Sound alerts on",
    soundMuted: "Sound alerts muted",
    ttsEnabled: "Voice readout (TTS) on",
    ttsDisabled: "Voice readout (TTS) off",
    toggleSound: "Toggle sound",
    toggleTts: "Toggle voice readout",
  },
  wakeLock: {
    active: "Screen awake",
    inactive: "Screen lock inactive",
    unsupported: "Screen wake lock unsupported",
    tooltip: "Keeps the screen awake during service",
  },
  ticket: {
    tableLabel: "Table {table}",
    waiterLabel: "Waiter: {name}",
    itemsCount: "{count} dishes",
    emptyColumn: "No tickets in this column",
    notePrefix: "Note: {note}",
  },
};

export const waiterEn: Messages["waiter"] = {
  title: "Dolphin Waiter",
  tabs: {
    tables: "Tables",
    readyToServe: "Ready to serve",
    kitchenNotices: "Kitchen notices",
  },
  actions: {
    openTable: "Open table",
    takeOrder: "Take order",
    sendToKitchen: "Send to kitchen",
    requestCheck: "Request check",
    pickupDishes: "Pick up dishes",
    notifyKitchen: "Notify kitchen",
  },
  messages: {
    toKitchen: "Message to kitchen",
    placeholder: "e.g. Table 4 needs rush on mains or no onions...",
    send: "Send notice",
    sent: "Notice sent to kitchen",
    empty: "No notices sent to kitchen",
    selectTable: "Select a table",
    readyEmpty: "No dishes waiting for pickup",
    readyForTable: "Ready for table {table}",
  },
  roleRestriction: {
    title: "Waiter access only",
    description:
      "This view is optimized for waiters, captains, and floor managers. Switch users or request permissions if you need to take orders.",
    switchUser: "Switch employee",
  },
};

export const offlineEn: Messages["offline"] = {
  states: {
    online: "Online",
    offline: "Offline",
    syncing: "Syncing",
    queued: "Queued pending",
    syncConflict: "Sync conflict",
    sessionExpired: "Session expired",
  },
  actions: {
    retryNow: "Retry now",
    dismiss: "Dismiss",
  },
  details: {
    pendingCount: "{count} pending operations",
    conflictHint:
      "A local change does not match the server. Review before retrying.",
    sessionExpiredHint:
      "Sign in again to resume syncing without losing changes.",
    offlineHint:
      "Orders are saved locally and will sync when connection returns.",
  },
};
