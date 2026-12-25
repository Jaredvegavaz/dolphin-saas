import { expect, type Page } from "@playwright/test";
import { issueRegistrationInvitation } from "../src/lib/registration-invitation";

export interface PageErrorCollector {
  consoleErrors: string[];
  pageErrors: string[];
}

/**
 * Attaches listeners before navigation to capture browser console errors
 * and uncaught runtime exceptions without using `any`.
 */
export function attachErrorCollectors(page: Page): PageErrorCollector {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });

  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  return { consoleErrors, pageErrors };
}

export function isJsonRecord(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export const TENANT_SECRET_LEAK_MARKERS: readonly string[] = [
  "CME240101AB1",
  "cm-roma-delivery-webhook-secret-demo",
  "whsec_",
  "pinHash",
  "passwordHash",
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
];

export function assertNoLeakedSecrets(
  content: string,
  extraForbidden: readonly string[] = [],
): void {
  for (const token of [...TENANT_SECRET_LEAK_MARKERS, ...extraForbidden]) {
    expect(content, `Unexpected leaked marker "${token}"`).not.toContain(token);
  }
}

/** Accounts need a code; needs the DATABASE_URL of the app under test. */
export function createInvitation(email: string): Promise<string> {
  return issueRegistrationInvitation(email);
}
