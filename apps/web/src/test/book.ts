import { fireEvent, screen } from '@testing-library/react';

/** Ends the animation layer that matches `selector`, if there is one (there is none with reduced motion). */
function settle(container: ParentNode, selector: string) {
  const layer = container.querySelector(selector);
  if (layer) fireEvent.animationEnd(layer);
}

/**
 * Opens the closed book and turns from its index to the first entry, finishing the animations on
 * the way, so a test starts where the book opened before it had an index (feature 007). The layers
 * are looked for inside `container` (the rendered book), or in the whole document.
 */
export function openToFirstEntry(container: ParentNode = document) {
  fireEvent.click(screen.getByRole('button', { name: /Abrir el diario/ }));
  settle(container, '.book-turn--cover');
  fireEvent.click(screen.getByRole('button', { name: /siguiente$/ }));
  settle(container, '.book-turn__leaf');
}
