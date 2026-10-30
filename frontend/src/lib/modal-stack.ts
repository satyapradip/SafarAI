/**
 * Open modal layers (Dialog, Sheet), innermost last. Only the top layer handles Escape and traps Tab, so a
 * dialog opened inside a sheet closes first and the sheet keeps its own trap. Body scrolling is locked while
 * any layer is open.
 */
const layers: symbol[] = [];

export function pushLayer(): symbol {
  const id = Symbol('modal-layer');
  layers.push(id);
  return id;
}

export function removeLayer(id: symbol): void {
  const index = layers.indexOf(id);
  if (index !== -1) layers.splice(index, 1);
}

export function isTopLayer(id: symbol): boolean {
  return layers[layers.length - 1] === id;
}

export function openLayerCount(): number {
  return layers.length;
}

/** Elements that can take keyboard focus inside a layer. */
export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Where Tab should move inside a trapped layer: the index to focus, or null to let the browser move focus
 * normally. Focus wraps from the last element to the first (and back with Shift+Tab); from outside the layer
 * (index -1) it enters at the first or last element. With nothing focusable, focus stays on the layer (-1).
 */
export function focusTrapTarget(count: number, currentIndex: number, backwards: boolean): number | null {
  if (count === 0) return -1;
  if (currentIndex === -1) return backwards ? count - 1 : 0;
  if (!backwards && currentIndex === count - 1) return 0;
  if (backwards && currentIndex === 0) return count - 1;
  return null;
}
