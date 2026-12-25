import { type AlphaMask, maskOf } from './alphaMask';

/** Reads each picture named and answers with its mask, or nothing if it cannot. */
self.onmessage = async ({ data: { path, w, h } }: MessageEvent<{ path: string; w: number; h: number }>) => {
  let mask: AlphaMask | null = null;
  try {
    const picture = await createImageBitmap(await (await fetch(path)).blob());
    mask = maskOf(picture, { x: 0, y: 0, width: w, height: h }, w, h);
    picture.close();
  } catch {
    // The page makes its own.
  }
  self.postMessage({ path, mask });
};
