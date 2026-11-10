/**
 * A unique id such as `entry-3f2a…`. `crypto.randomUUID` only exists in secure contexts, so the
 * app opened over plain http on a local network (to try it on a phone) falls back to a random string.
 */
export function newId(prefix: string): string {
  const unique =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${unique}`;
}
