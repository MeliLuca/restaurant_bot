import { useState } from "react";
import { toast } from "sonner";
import { errorText } from "@/lib/settings/error-text";
import { useT } from "@/lib/i18n/use-translation";

/** One write at a time, then read again, then say how it went. Resolves true
 *  when done, so a panel knows whether it may close. */
export function useRun(onChanged: () => Promise<void>) {
  const t = useT();
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, success: string): Promise<boolean> {
    setBusy(true);
    try {
      await action();
      await onChanged();
      toast.success(success);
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
