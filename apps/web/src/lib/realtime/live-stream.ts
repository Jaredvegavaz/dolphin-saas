import { liveListener, type LiveTopic } from "@dolphin/db/live";

const HEARTBEAT_MS = 25_000;

/** Server-sent events that only say which topic changed; the screen then asks for its data. */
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

      const unsubscribe = liveListener.subscribe({
        locationId,
        topics,
        onChange: (topic) => send(`event: change\ndata: ${topic}\n\n`),
      });
      // Keeps proxies from closing a quiet connection.
      const heartbeat = setInterval(() => send(": keepalive\n\n"), HEARTBEAT_MS);

      stop = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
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
      send(`event: ready\ndata: ${locationId}\n\n`);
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
