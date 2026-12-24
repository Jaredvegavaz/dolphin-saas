import type { KdsTicketDto } from "./types";

export function playKdsNotificationChime(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(784, ctx.currentTime);
    osc.frequency.setValueAtTime(988, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore browser autoplay restrictions.
  }
}

export function speakEsMxTicketAnnouncement(ticket: KdsTicketDto): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    const target =
      ticket.tableName ?? ticket.customerName ?? `pedido ${ticket.dailyFolio}`;
    const allergyPrefix = ticket.hasAllergy ? "Alerta médica de alergia. " : "";
    const utterance = new SpeechSynthesisUtterance(
      `${allergyPrefix}Nuevo pedido, ${target}.`,
    );
    utterance.lang = "es-MX";
    utterance.rate = 1.02;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors.
  }
}
