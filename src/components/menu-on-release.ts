/** Moving this far with the right button down is a drag, not a click. */
export const DRAG_DISTANCE = 6;

/** Windows sends `contextmenu` just after the release that ends a drag. */
const AFTER_DRAG_MS = 100;

/**
 * Lets the right mouse button drag inside `node` (web only). A Mac asks for
 * the menu as soon as the button goes down, before a click can be told from
 * a drag, so the request waits for the release and is dropped after a drag.
 * Menus asked for in another way, like Ctrl+click, open at once.
 */
export function menuOnRelease(node: HTMLElement): () => void {
  let press: {
    x: number;
    y: number;
    moved: boolean;
    /** What asked for a menu while the button was down. */
    asked: EventTarget | null;
  } | null = null;
  let draggedAt = Number.NEGATIVE_INFINITY;

  const onDown = (event: PointerEvent) => {
    press =
      event.pointerType === 'mouse' && event.button === 2
        ? { x: event.clientX, y: event.clientY, moved: false, asked: null }
        : null;
  };
  const onMove = (event: PointerEvent) => {
    if (!press || press.moved) return;
    press.moved =
      Math.hypot(event.clientX - press.x, event.clientY - press.y) >=
      DRAG_DISTANCE;
  };
  const onUp = (event: PointerEvent) => {
    if (!press) return;
    const { moved, asked } = press;
    press = null;
    if (moved) {
      draggedAt = Date.now();
      return;
    }
    asked?.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        button: 2,
        clientX: event.clientX,
        clientY: event.clientY,
      }),
    );
  };
  const onCancel = () => {
    press = null;
  };
  const onMenu = (event: MouseEvent) => {
    if (!press && Date.now() - draggedAt >= AFTER_DRAG_MS) return;
    event.preventDefault();
    event.stopPropagation();
    if (press) press.asked = event.target;
  };

  // A drag can end outside the node, so everything after the press is
  // followed on the window.
  node.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove, true);
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointercancel', onCancel, true);
  window.addEventListener('contextmenu', onMenu, true);
  return () => {
    node.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onCancel, true);
    window.removeEventListener('contextmenu', onMenu, true);
  };
}
