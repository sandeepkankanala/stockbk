import { useCallback, useEffect, useState } from 'react';
import { getNiftyMarketStatus } from '../services/api';
import type { NiftyMarketStatus } from '../types';

export function useNiftyMarketStatus(refreshKey = 0, refreshOnLoad = true) {
  const [status, setStatus] = useState<NiftyMarketStatus | null>(null);
  const [loading, setLoading] = useState(refreshOnLoad);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (force = true) => {
    setLoading(true);
    setError(null);
    try {
      const data = await getNiftyMarketStatus(force);
      setStatus(data);
    } catch (err) {
      setStatus(null);
      setError(err instanceof Error ? err.message : 'Failed to load NIFTY status');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (refreshOnLoad || refreshKey > 0) {
      void refresh(true);
    }
  }, [refreshKey, refreshOnLoad, refresh]);

  return { status, loading, error, refresh };
}
