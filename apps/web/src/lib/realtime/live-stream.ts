import { liveListener, type LiveTopic } from "@dolphin/db/live";

const HEARTBEAT_MS = 25_000;
/** A little before the host cuts the request at `maxDuration`, which counts as an error. */
const RENEW_MS = 280_000;

/**
 * Server-sent events that only say which topic changed; the screen then asks for its data.
 * `ready` and `down` say whether changes are being announced, not just that the request is open.
 */
export function createLiveStream(
  request: Request,
  locationId: string,
  topics: readonly LiveTopic[],
): Response {
  const encoder = new TextEncoder();
  let stop: () => void = () => undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          stop();
        }
      };

      send(": open\n\n");
      const unsubscribe = liveListener.subscribe({
        locationId,
        topics,
        onChange: (topic) => send(`event: change\ndata: ${topic}\n\n`),
        onListening: (listening) =>
          send(`event: ${listening ? "ready" : "down"}\ndata: ${locationId}\n\n`),
      });
      // Keeps proxies from closing a quiet connection.
      const heartbeat = setInterval(() => send(": keepalive\n\n"), HEARTBEAT_MS);

      const renewal = setTimeout(() => {
        send(`event: renew\ndata: ${locationId}\n\n`);
        stop();
      }, RENEW_MS);

      stop = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        clearTimeout(renewal);
        unsubscribe();
        request.signal.removeEventListener("abort", stop);
        try {
          controller.close();
        } catch {
          // Already closed by the browser.
        }
      };

      if (request.signal.aborted) {
        stop();
        return;
      }
      request.signal.addEventListener("abort", stop, { once: true });
    },
    cancel() {
      stop();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
