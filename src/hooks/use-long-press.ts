"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** How long a finger has to stay down before it counts as a long press */
export const LONG_PRESS_MS = 500;
/** Movement that turns a press into a scroll; a phone row is ~68px tall */
export const LONG_PRESS_SLOP_PX = 10;

/**
 * Tap vs long press on one element, for touch first.
 *
 * - A short tap still fires `onClick` straight away — adding a dish must stay
 *   instant.
 * - Held for LONG_PRESS_MS without moving: `onLongPress` fires (while the
 *   finger is still down, so the waiter feels it happen) and the click that
 *   the browser sends on release is swallowed.
 * - Moving more than the slop, or the browser taking the gesture over for a
 *   scroll (pointercancel), aborts it.
 *
 * `pressing` is true from touch-down until either outcome, for the fill
 * animation. The context menu is suppressed so Android's own long-press
 * (text selection, "copy link") never competes; pair it with `select-none`
 * and `-webkit-touch-callout: none` on the element.
 *
 * Without `onLongPress` the hook is inert and only passes the click through.
 */
export function useLongPress(
  /** The tap. On a link, pass a no-op: the link navigates by itself, and a
   * long press cancels that navigation (preventDefault on the click). */
  onClick: () => void,
  onLongPress: (() => void) | undefined,
) {
  const [pressing, setPressing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
    setPressing(false);
  }, []);

  useEffect(() => clear, [clear]);

  if (!onLongPress) {
    return { pressing: false, handlers: { onClick: () => onClick() } };
  }

  return {
    pressing,
    handlers: {
      onPointerDown: (e: React.PointerEvent) => {
        // the second finger of a pinch (floor map) is never a long press
        if (e.button !== 0 || !e.isPrimary) {
          clear();
          return;
        }
        fired.current = false;
        start.current = { x: e.clientX, y: e.clientY };
        setPressing(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          timer.current = null;
          fired.current = true;
          setPressing(false);
          onLongPress();
        }, LONG_PRESS_MS);
      },
      onPointerMove: (e: React.PointerEvent) => {
        const s = start.current;
        if (!s || !timer.current) return;
        if (
          Math.abs(e.clientX - s.x) > LONG_PRESS_SLOP_PX ||
          Math.abs(e.clientY - s.y) > LONG_PRESS_SLOP_PX
        ) {
          clear();
        }
      },
      onPointerUp: clear,
      onPointerCancel: clear,
      onPointerLeave: clear,
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
      onClick: (e: React.MouseEvent) => {
        if (fired.current) {
          fired.current = false;
          e.preventDefault();
          return;
        }
        onClick();
      },
    },
  };
}
