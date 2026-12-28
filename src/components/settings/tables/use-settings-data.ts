import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/use-translation";
import { errorText } from "@/lib/settings/error-text";

/**
 * What a settings page reads. `loading` and `error` cover the first load only:
 * after it, a failed `refresh` throws to whoever asked (who shows a toast), so
 * an open panel and its draft stay on screen. `load` must be a stable function.
 */
export function useSettingsData<T>(
  load: () => Promise<T>,
  allowed: boolean,
  failMessage: string,
) {
  const t = useT();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  const refresh = useCallback(async () => {
    if (!allowed) return;
    const next = await load();
    loaded.current = true;
    setData(next);
    setError(null);
  }, [allowed, load]);

  const retry = useCallback(() => {
    refresh().catch((e) => {
      if (!loaded.current) setError(errorText(e, t, failMessage));
    });
  }, [refresh, failMessage, t]);

  useEffect(() => retry(), [retry]);

  return { data, error, loading: data === null, refresh, retry };
}
