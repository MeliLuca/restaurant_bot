"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useT } from "@/lib/i18n/use-translation";
import { errorText } from "@/lib/settings/error-text";

/**
 * The data of one settings page. `error` is only for a first load that failed:
 * `SettingsPage` unmounts its content on it, so a failed re-read after a save is
 * a toast, or open panels and drafts would vanish.
 *
 * `load` must be stable (declare it outside the component).
 */
export function useSettingsData<T>(
  allowed: boolean,
  load: () => Promise<T>,
  failMessage: string,
) {
  const t = useT();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  const refresh = useCallback(async () => {
    // not allowed yet: stay loading, AuthGate may grant it a moment later
    if (!allowed) return;
    try {
      const next = await load();
      loaded.current = true;
      setData(next);
      setError(null);
    } catch (e) {
      const message = errorText(e, t, failMessage);
      if (loaded.current) toast.error(message);
      else setError(message);
    }
  }, [allowed, load, failMessage, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { data, error, refresh };
}
