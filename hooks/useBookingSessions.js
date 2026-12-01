import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import useAxios from '../config/AXIOS_API';

const initial = { rows: [], page: -1, totalPages: 0, loading: true, error: '' };

export default function useBookingSessions({ path, statuses, enabled = true }) {
  const client = useAxios();
  const request = useRef(null);
  const [result, setResult] = useState(initial);

  const load = useCallback(async (page = 0) => {
    if (!enabled || (page > 0 && request.current)) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setResult(prev => ({ ...prev, loading: true, error: '' }));

    try {
      const responses = await Promise.all(statuses.map(status => client.get(path, {
        signal: controller.signal,
        params: { status, pageNo: page, pageSize: 10, sortBy: 'sessionDate', sortDir: 'asc' },
      })));
      if (controller.signal.aborted) return;
      const fetched = responses.flatMap(response => response.data?.content ?? []);
      const totalPages = Math.max(0, ...responses.map(response => response.data?.totalPages ?? 0));
      setResult(prev => ({
        rows: [...new Map([...(page ? prev.rows : []), ...fetched].map(item => [item.id, item])).values()],
        page, totalPages, loading: false, error: '',
      }));
    } catch (error) {
      if (!controller.signal.aborted) setResult(prev => ({ ...prev, loading: false, error: error.message }));
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, [client, enabled, path, statuses]);

  useFocusEffect(useCallback(() => {
    load();
    return () => request.current?.abort();
  }, [load]));

  function loadMore() {
    if (!result.loading && !result.error && result.page >= 0 && result.page + 1 < result.totalPages) {
      load(result.page + 1);
    }
  }

  return { ...result, loading: enabled && result.loading, refresh: load, loadMore };
}
