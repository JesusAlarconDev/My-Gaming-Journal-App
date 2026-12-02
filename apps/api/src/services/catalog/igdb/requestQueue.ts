export interface QueueLimits {
  /** How many tasks may start within `windowMs`. */
  perWindow?: number;
  windowMs?: number;
  /** How many tasks may be running at once. */
  maxOpen?: number;
}

/** Runs a task when the limits allow it, in the order the tasks arrived. */
export type RequestQueue = <T>(task: () => Promise<T>) => Promise<T>;

/** IGDB allows 4 requests per second and 8 open at once; going over answers 429. */
export function createRequestQueue({
  perWindow = 4,
  windowMs = 1000,
  maxOpen = 8,
}: QueueLimits = {}): RequestQueue {
  const waiting: (() => void)[] = [];
  /** When the tasks of the current window started. */
  const starts: number[] = [];
  let open = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const pump = (): void => {
    while (waiting.length > 0 && open < maxOpen) {
      const now = Date.now();
      while (starts.length > 0 && now - starts[0]! >= windowMs) starts.shift();
      if (starts.length >= perWindow) {
        timer ??= setTimeout(
          () => {
            timer = undefined;
            pump();
          },
          starts[0]! + windowMs - now,
        );
        return;
      }
      starts.push(now);
      open += 1;
      waiting.shift()!();
    }
  };

  return <T>(task: () => Promise<T>) =>
    new Promise<T>((resolve, reject) => {
      waiting.push(() => {
        void Promise.resolve()
          .then(task)
          .then(resolve, reject)
          .finally(() => {
            open -= 1;
            pump();
          });
      });
      pump();
    });
}
