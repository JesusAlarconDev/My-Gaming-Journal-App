import { useEffect, useRef, useState, type FocusEvent } from 'react';

interface DismissTimerOptions {
  /** How long the thing stays, in milliseconds, counted from the last pause. */
  ms: number;
  /** Called once when the time is up. */
  onExpire: () => void;
  /** False while there is nothing to dismiss: no timer runs. */
  active?: boolean;
  /** A new value means a new thing to dismiss: the count starts again, as if nothing was on it. */
  resetKey?: unknown;
}

/**
 * A timer for a notice that goes away by itself, kept from taking the player by surprise: it waits
 * while the pointer or the keyboard focus is on the notice, and when they leave it counts the whole
 * time again. Spread the returned handlers on the element of the notice.
 */
export function useDismissTimer({ ms, onExpire, active = true, resetKey }: DismissTimerOptions) {
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);
  const [seenKey, setSeenKey] = useState(resetKey);
  const expire = useRef(onExpire);

  useEffect(() => {
    expire.current = onExpire;
  });

  // A different notice is a different element: whatever the old one had under the pointer is gone.
  if (seenKey !== resetKey) {
    setSeenKey(resetKey);
    setHovering(false);
    setFocused(false);
  }

  const paused = hovering || focused;
  useEffect(() => {
    if (!active || paused) return;
    const timer = setTimeout(() => expire.current(), ms);
    return () => clearTimeout(timer);
  }, [active, paused, ms, resetKey]);

  return {
    onMouseEnter: () => setHovering(true),
    onMouseLeave: () => setHovering(false),
    onFocus: () => setFocused(true),
    // Focus moving between the controls of the notice is not leaving it.
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    },
  };
}
