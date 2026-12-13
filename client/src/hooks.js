import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from './api';

export function useResource(url) {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    api.get(url, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setResult({ url, revision, data });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ url, revision, error: errorMessage(error) });
      });
    return () => controller.abort();
  }, [url, revision]);
  if (result?.url !== url || result?.revision !== revision) return { loading: true, refresh };
  return { ...result, refresh };
}

export function useAction() {
  const running = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function run(action) {
    if (running.current) return;
    running.current = true;
    setPending(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      running.current = false;
      setPending(false);
    }
  }
  return { pending, error, run };
}
