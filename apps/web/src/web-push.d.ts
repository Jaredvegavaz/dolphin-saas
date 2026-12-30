/** Only what Dolphin uses: the published types still describe the previous major version. */
declare module "web-push" {
  export interface PushTarget {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  }

  export interface PushOptions {
    vapidDetails: { subject: string; publicKey: string; privateKey: string };
    TTL: number;
    urgency: "very-low" | "low" | "normal" | "high";
    topic?: string;
    timeout: number;
  }

  export function sendNotification(
    target: PushTarget,
    payload: string,
    options: PushOptions,
  ): Promise<{ statusCode: number }>;

  export function generateRequestDetails(
    target: PushTarget,
    payload: string,
    options: PushOptions,
  ): { endpoint: string; headers: Record<string, string | number>; body: Buffer };
}
