/**
 * Joins bursts of changes into one refresh and never runs two at once: a change that arrives
 * during a refresh causes exactly one more, so the last state always wins.
 */
export function createRefreshScheduler(refresh: () => Promise<unknown>, delayMs = 200) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running = false;
  let again = false;
  let stopped = false;

  async function run() {
    timer = null;
    running = true;
    try {
      await refresh();
    } catch {
      // The next change or the safety refresh tries again.
    } finally {
      running = false;
      if (again && !stopped) {
        again = false;
        request();
      }
    }
  }

  function request() {
    if (stopped) return;
    if (running) {
      again = true;
      return;
    }
    timer ??= setTimeout(() => void run(), delayMs);
  }

  return {
    request,
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}
