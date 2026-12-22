/** Try a download again after a short wait when it fails (a weak connection), then give up with the last error. */
export async function retry<T>(get: () => Promise<T>, waits = [700, 2000]): Promise<T> {
  for (const ms of waits) {
    try {
      return await get();
    } catch {
      await new Promise((r) => setTimeout(r, ms));
    }
  }
  return get();
}
