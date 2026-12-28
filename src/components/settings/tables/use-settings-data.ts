import { useCallback, useEffect, useRef, useState } from "react";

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
      if (!loaded.current) setError(e instanceof Error ? e.message : failMessage);
    });
  }, [refresh, failMessage]);

  useEffect(() => retry(), [retry]);

  return { data, error, loading: data === null, refresh, retry };
}
