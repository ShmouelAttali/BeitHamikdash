import { retry } from '../engine/retry';
import { setErosion } from './terrain';

/** Fetches the wadis and spurs of the hills round about. If it can't be had, the hills are smooth. */
export async function loadErosion(): Promise<void> {
  try {
    const bytes = await retry(async () => {
      const res = await fetch(`${import.meta.env.BASE_URL}terrain/erosion.bin`);
      if (!res.ok) throw new Error(`erosion.bin: ${res.status}`);
      return res.arrayBuffer();
    });
    setErosion(new Int8Array(bytes));
  } catch (e) {
    console.warn('the hills will be smooth', e);
  }
}
