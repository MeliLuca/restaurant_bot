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
 * Where an in-app link takes this page, or null when the page stays: a new
 * tab, a download, the address already open. Other sites are null too, the
 * browser's own `beforeunload` question covers them.
 * `current` is path plus query, as in the address bar.
 */
export function leaveTarget(click: LinkClick, current: string): string | null {
  if (click.button !== 0) return null;
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return null;
  if (click.download || (click.target && click.target !== "_self")) return null;
  const href = click.href;
  if (!href || !href.startsWith("/") || href.startsWith("//")) return null;
  return href.split("#")[0] === current ? null : href;
}
