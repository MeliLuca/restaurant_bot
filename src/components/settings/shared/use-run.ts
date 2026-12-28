import { useState } from "react";
import { toast } from "sonner";
import { errorText } from "@/lib/settings/error-text";
import { useT, type TFn } from "@/lib/i18n/use-translation";

/** Read again after a write. A failure here is not a failed write: saying so
 *  would send the user to save the same thing twice. */
export async function reread(onChanged: () => Promise<void>, t: TFn): Promise<void> {
  try {
    await onChanged();
  } catch (e) {
    console.error(e);
    toast.warning(t("settingsUi.staleList"));
  }
}

/** One write at a time, then say how it went and read again. Resolves true
 *  when done, so a panel knows whether it may close. */
export function useRun(onChanged: () => Promise<void>) {
  const t = useT();
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, success: string): Promise<boolean> {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      await reread(onChanged, t);
      return true;
    } catch (e) {
      toast.error(errorText(e, t));
      // what did go through must show, even when a later step failed
      await onChanged().catch(() => {});
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, run };
}
