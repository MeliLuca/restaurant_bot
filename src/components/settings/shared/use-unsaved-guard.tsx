"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useT } from "@/lib/i18n/use-translation";
import { guardLeaving, leaveTarget } from "@/lib/settings/leave";

/**
 * Asks before unsaved changes are lost, while `dirty`:
 * - closing or reloading the window: the browser's own question;
 * - any in-app link (chips, sidebar): caught before Next sees the click;
 * - buttons outside the page that leave it ("Cambia utente", the chat toast):
 *   they call `leaveSafely`;
 * - anything else that drops the draft, such as a tab inside the page: wrap it
 *   in `confirmLeave`, which runs it at once when there is nothing to lose.
 *
 * Render `dialog` once in the page.
 *
 * Known limit: the browser's Back button is not caught. Next 14's router gives
 * no way to stop it, and faking history entries breaks Back everywhere else.
 */
export function useUnsavedGuard(dirty: boolean): {
  confirmLeave: (go: () => void) => void;
  dialog: React.ReactNode;
} {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const stay = useRef<HTMLButtonElement>(null);

  const ask = useCallback((go: () => void) => {
    pending.current = go;
    setOpen(true);
  }, []);

  const confirmLeave = useCallback(
    (go: () => void) => {
      if (dirty) ask(go);
      else go();
    },
    [dirty, ask],
  );

  useEffect(() => {
    if (!dirty) return;

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!link) return;
      const href = leaveTarget(
        {
          button: e.button,
          metaKey: e.metaKey,
          ctrlKey: e.ctrlKey,
          shiftKey: e.shiftKey,
          altKey: e.altKey,
          href: link.getAttribute("href"),
          target: link.getAttribute("target"),
          download: link.hasAttribute("download"),
        },
        window.location.href,
      );
      if (!href) return;
      e.preventDefault();
      // Immediate: with two guards on a page only one may ask
      e.stopImmediatePropagation();
      ask(() => router.push(href));
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    const release = guardLeaving(ask);
    return () => {
      release();
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, ask, router]);

  const dialog = (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className="max-w-sm"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          stay.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("settingsUi.leaveTitle")}</DialogTitle>
          <DialogDescription>{t("settingsUi.leaveBody")}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:space-x-0">
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => {
              setOpen(false);
              pending.current?.();
              pending.current = null;
            }}
          >
            {t("settingsUi.leaveAnyway")}
          </Button>
          <Button ref={stay} type="button" className="h-11" onClick={() => setOpen(false)}>
            {t("settingsUi.stay")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  return { confirmLeave, dialog };
}
