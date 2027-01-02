"use client";

import { useCallback, useEffect, useState } from "react";

type Answer<T> = { data: T; error: unknown };

/**
 * Runs a database query when the page opens and again on reload().
 * Pass a function that does not change between renders (wrap it in useCallback).
 */
export function useQuery<T>(query: () => PromiseLike<Answer<T>>) {
  const [result, setResult] = useState<{ data: T | null; failed: boolean; query: unknown }>({ data: null, failed: false, query: null });

  const reload = useCallback(async () => {
    const { data, error } = await query();
    // A failed reload keeps what is already on the screen.
    setResult((current) => (error && current.data !== null && current.query === query ? current : { data: error ? null : data, failed: Boolean(error), query }));
  }, [query]);

  useEffect(() => {
    let current = true;
    void Promise.resolve(query()).then(({ data, error }) => {
      if (current) setResult({ data: error ? null : data, failed: Boolean(error), query });
    });
    return () => { current = false; };
  }, [query]);

  // An answer to an earlier question, such as the previous filter, does not count.
  const loading = result.query !== query;
  return { data: loading ? null : result.data, failed: !loading && result.failed, loading, reload };
}
