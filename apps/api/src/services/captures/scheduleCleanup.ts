const HOUR_MS = 60 * 60 * 1000;

/**
 * Runs the clean-up of screenshots now and then every hour. A failure is logged and the next run
 * tries again. The timer does not keep the process alive. Answers how to stop it.
 */
export function scheduleCaptureCleanup(
  run: () => Promise<number>,
  everyMs: number = HOUR_MS,
  log: (message: string) => void = console.log,
): () => void {
  const clean = async () => {
    try {
      const deleted = await run();
      if (deleted > 0) log(`Removed ${deleted} screenshots nobody uses`);
    } catch (error) {
      // Only the kind of error: its message could carry addresses or ids.
      log(`The clean-up of screenshots failed (${(error as Error).name})`);
    }
  };
  void clean();
  const timer = setInterval(() => void clean(), everyMs);
  timer.unref();
  return () => clearInterval(timer);
}
