import { loadDataset, type Dataset } from "../data/load";
export function watchDataset(
  url: string | undefined,
  interval: number,
  receive: (data: Dataset) => void,
  failed: () => void,
) {
  let stopped = false;
  let next: ReturnType<typeof setTimeout>;
  let request: AbortController;
  async function poll() {
    request = new AbortController();
    const timeout = setTimeout(() => request.abort(), 15000);
    try {
      const data = await loadDataset(url, request.signal);
      if (!stopped) receive(data);
    } catch {
      if (!stopped) failed();
    } finally {
      clearTimeout(timeout);
      if (!stopped && url && interval) next = setTimeout(poll, interval * 1000);
    }
  }
  void poll();
  return () => {
    stopped = true;
    clearTimeout(next);
    request.abort();
  };
}
