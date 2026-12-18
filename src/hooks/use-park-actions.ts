"use client";

import { toast } from "sonner";
import { useT } from "@/lib/i18n/use-translation";
import { parkedErrorText } from "@/lib/parked/error-text";
import { parkedSync } from "@/lib/parked/instance";
import type { ParkedOrder } from "@/lib/parked/rules";
import { targetKey, useTicketStore } from "@/stores/ticket-store";

/** Pausa / Riprendi / Elimina, with their notices. Navigation is the caller's:
 * phone and till go to different places. */
export function useParkActions() {
  const t = useT();

  async function guarded(job: () => Promise<boolean>, failed: string) {
    try {
      return await job();
    } catch (e) {
      toast.error(failed, {
        description: parkedErrorText(e, t),
      });
      return false;
    }
  }

  return {
    /** Park the current ticket. False: nothing moved, stay on the screen. */
    pause: () => {
      const key = targetKey(useTicketStore.getState());
      if (!key) return Promise.resolve(false);
      return guarded(async () => {
        await parkedSync.park(key);
        return true;
      }, t("parked.saveFailed"));
    },
    resume: (row: ParkedOrder, force = false) =>
      guarded(() => parkedSync.resume(row, force), t("parked.resumeFailed")),
    discard: (row: ParkedOrder) =>
      guarded(async () => {
        await parkedSync.discard(row);
        return true;
      }, t("common.updateFailed")),
  };
}
