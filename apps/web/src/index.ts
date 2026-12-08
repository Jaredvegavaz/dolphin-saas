import { CentsSchema } from "@dolphin/domain";

export function formatSmokeLabel(cents: number): string {
  const valid = CentsSchema.parse(cents);
  return `${valid}`;
}
