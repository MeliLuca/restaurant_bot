/** A click on a link, reduced to what decides whether it leaves the page */
export type LinkClick = {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  /** The attribute as written, not the resolved address */
  href: string | null;
  target: string | null;
  download: boolean;
};

/**
 * Where an in-app link takes this page (path, query and anchor), or null when
 * the page stays: a new tab, a download, the address already open. Other sites
 * are null too, the browser's own `beforeunload` question covers them.
 * `current` is the full address, so links like "?tab=x" resolve against it.
 */
export function leaveTarget(click: LinkClick, current: string): string | null {
  if (click.button !== 0) return null;
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return null;
  if (click.download || (click.target && click.target !== "_self")) return null;
  if (!click.href) return null;
  const here = new URL(current);
  let to: URL;
  try {
    to = new URL(click.href, here);
  } catch {
    return null;
  }
  if (to.origin !== here.origin) return null;
  if (to.pathname === here.pathname && to.search === here.search) return null;
  return to.pathname + to.search + to.hash;
}

type Ask = (go: () => void) => void;
let guards: Ask[] = [];

/** While there are unsaved changes: `ask` gets every exit made with
 *  `leaveSafely`. Returns how to stop. Used by `useUnsavedGuard`. */
export function guardLeaving(ask: Ask): () => void {
  guards = [...guards, ask];
  return () => {
    guards = guards.filter((g) => g !== ask);
  };
}

/** For exits that are not links and live outside the page being edited, such as
 *  "Cambia utente": asks first when something is unsaved, else goes at once. */
export function leaveSafely(go: () => void): void {
  if (guards.length > 0) guards[0](go);
  else go();
}
