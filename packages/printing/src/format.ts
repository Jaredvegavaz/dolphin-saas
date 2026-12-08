import { z } from "zod";

export const PaperWidthSchema = z.union([z.literal(58), z.literal(80)]);
export type PaperWidth = z.infer<typeof PaperWidthSchema>;

export const ThermalPaperSizeSchema = z.enum(["58mm", "80mm"]);
export type ThermalPaperSize = z.infer<typeof ThermalPaperSizeSchema>;

export type PaperInput = PaperWidth | ThermalPaperSize;

export const THERMAL_WIDTHS = {
  "58mm": 32,
  "80mm": 48,
  58: 32,
  80: 48,
} as const;

export function resolvePaperSize(paper: PaperInput = "58mm"): ThermalPaperSize {
  if (paper === 80 || paper === "80mm") return "80mm";
  return "58mm";
}

export function resolveColumnWidth(paper: PaperInput = "58mm"): number {
  return THERMAL_WIDTHS[resolvePaperSize(paper)];
}

export interface FormattedTicketResult {
  text: string;
  lines: string[];
  width: number;
  paperWidth: ThermalPaperSize;
  qrCodePayload?: string;
}

const CHAR_REPLACEMENTS: Readonly<Record<string, string>> = {
  "\u00e1": "a",
  "\u00e9": "e",
  "\u00ed": "i",
  "\u00f3": "o",
  "\u00fa": "u",
  "\u00fc": "u",
  "\u00f1": "n",
  "\u00c1": "A",
  "\u00c9": "E",
  "\u00cd": "I",
  "\u00d3": "O",
  "\u00da": "U",
  "\u00dc": "U",
  "\u00d1": "N",
  "\u00bf": "?",
  "\u00a1": "!",
};

/**
 * Sanitizes strings to printable 7-bit ASCII (preserving LF/CR) for ESC/POS thermal printers.
 */
export function sanitizeText(text: string | null | undefined): string {
  if (!text) return "";

  const normalized = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  let result = "";

  for (const ch of normalized) {
    const mapped = CHAR_REPLACEMENTS[ch];
    if (mapped !== undefined) {
      result += mapped;
      continue;
    }
    const code = ch.charCodeAt(0);
    if ((code >= 32 && code <= 126) || code === 10 || code === 13) {
      result += ch;
    } else {
      result += " ";
    }
  }
  return result;
}

export function alignLeft(text: string, width: number): string {
  const clean = sanitizeText(text);
  if (clean.length > width) return clean.slice(0, width);
  return clean.padEnd(width, " ");
}

export function alignRight(text: string, width: number): string {
  const clean = sanitizeText(text);
  if (clean.length > width) return clean.slice(0, width);
  return clean.padStart(width, " ");
}

export function alignCenter(text: string, width: number): string {
  const clean = sanitizeText(text);
  if (clean.length >= width) return clean.slice(0, width);
  const totalPadding = width - clean.length;
  const leftPadding = Math.floor(totalPadding / 2);
  const rightPadding = totalPadding - leftPadding;
  return `${" ".repeat(leftPadding)}${clean}${" ".repeat(rightPadding)}`;
}

export function divider(char: string = "-", width: number = 32): string {
  const fill = sanitizeText(char).charAt(0) || "-";
  return fill.repeat(width);
}

export function wrapText(text: string, width: number): string[] {
  const clean = sanitizeText(text).trim();
  if (!clean) return [];

  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    if (word.length > width) {
      if (currentLine) {
        lines.push(currentLine);
        currentLine = "";
      }
      for (let i = 0; i < word.length; i += width) {
        lines.push(word.slice(i, i + width));
      }
      continue;
    }

    if (!currentLine) {
      currentLine = word;
    } else if (currentLine.length + 1 + word.length <= width) {
      currentLine += ` ${word}`;
    } else {
      lines.push(currentLine);
      currentLine = word;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }
  return lines;
}

export function formatKeyValueLine(key: string, value: string, width: number): string {
  const cleanKey = sanitizeText(key).trim();
  const cleanVal = sanitizeText(value).trim();

  if (cleanKey.length + cleanVal.length + 1 <= width) {
    const spaces = width - cleanKey.length - cleanVal.length;
    return `${cleanKey}${" ".repeat(spaces)}${cleanVal}`;
  }

  const maxKeyWidth = width - cleanVal.length - 1;
  if (maxKeyWidth > 5) {
    const wrappedKey = wrapText(cleanKey, width);
    if (wrappedKey.length > 1) {
      const head = wrappedKey.slice(0, -1);
      const last = wrappedKey[wrappedKey.length - 1]!;
      if (last.length + cleanVal.length + 1 <= width) {
        const spaces = width - last.length - cleanVal.length;
        return [...head, `${last}${" ".repeat(spaces)}${cleanVal}`].join("\n");
      }
      return [...wrappedKey, alignRight(cleanVal, width)].join("\n");
    }
  }

  return `${alignLeft(cleanKey, width)}\n${alignRight(cleanVal, width)}`;
}

const mxnFormatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMxnCents(cents: number, showPlusSign = false): string {
  const abs = mxnFormatter.format(Math.abs(cents) / 100);
  if (cents < 0) return `-${abs}`;
  if (cents > 0 && showPlusSign) return `+${abs}`;
  return abs;
}

export function formatTicketDateTime(
  date: Date | string,
  timeZone: string = "America/Mexico_City"
): { date: string; time: string } {
  const d = typeof date === "string" ? new Date(date) : date;
  const dateStr = new Intl.DateTimeFormat("es-MX", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
  const timeStr = new Intl.DateTimeFormat("es-MX", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return { date: dateStr, time: timeStr };
}

export interface TicketWriter {
  lines: string[];
  addLine: (str: string) => void;
  addWrappedLeft: (str: string, prefix?: string) => void;
  addCenter: (str: string) => void;
  addWrappedCenter: (str: string) => void;
  addDivider: (char?: string) => void;
  addKeyValue: (key: string, val: string) => void;
}

export function createTicketWriter(width: number): TicketWriter {
  const lines: string[] = [];

  const addLine = (str: string) => {
    lines.push(alignLeft(str, width).trimEnd());
  };

  const addWrappedLeft = (str: string, prefix = "") => {
    const wrapped = wrapText(`${prefix}${str}`, width);
    for (const line of wrapped) {
      addLine(line);
    }
  };

  const addCenter = (str: string) => {
    lines.push(alignCenter(str, width).trimEnd());
  };

  const addWrappedCenter = (str: string) => {
    const wrapped = wrapText(str, width);
    for (const line of wrapped) {
      addCenter(line);
    }
  };

  const addDivider = (char: string = "-") => {
    if (char === "-") {
      lines.push("- ".repeat(Math.floor(width / 2)).trimEnd());
    } else {
      lines.push(divider(char, width).trimEnd());
    }
  };

  const addKeyValue = (key: string, val: string) => {
    const formatted = formatKeyValueLine(key, val, width);
    for (const sub of formatted.split("\n")) {
      lines.push(alignLeft(sub, width).trimEnd());
    }
  };

  return {
    lines,
    addLine,
    addWrappedLeft,
    addCenter,
    addWrappedCenter,
    addDivider,
    addKeyValue,
  };
}
