/** Resolves with `value` after `ms` to exercise loading states. A copy is returned so callers can't mutate mock data. */
export async function respond<T>(value: T, ms: number): Promise<T> {
  if (ms > 0) await new Promise((resolve) => setTimeout(resolve, ms));
  return structuredClone(value);
}

/**
 * Waits `ms` and only then runs `work`, like a server would, so what it reads or changes is the
 * state at that moment. A copy of the result is returned; if `work` throws the promise rejects.
 */
export async function perform<T>(work: () => T, ms: number): Promise<T> {
  if (ms > 0) await new Promise((resolve) => setTimeout(resolve, ms));
  return structuredClone(work());
}
