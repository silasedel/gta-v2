// PNG encoder and thumbnailer for texCpuDrop.v2.js. A canvas's pixels arrive as an ImageBitmap and leave as a PNG Blob
// (plus, when asked, its small thumbnail, so the canvas is read back once instead of twice). Chrome encodes canvas.toBlob / convertToBlob on the main thread in idle slices, and createImageBitmap with
// a resize on the main thread ran synchronously there (60 fps pass, Nov 21: ~0.4 s of main thread per 9 s downtown
// drive), so both happen here instead.
self.onmessage = async (e) => {
  const { id, bmp, thumb } = e.data;
  try {
    let t = null;
    if (thumb) t = await createImageBitmap(bmp, thumb);
    let blob = null;
    {
      const canvas = new OffscreenCanvas(bmp.width, bmp.height);
      canvas.getContext('2d').drawImage(bmp, 0, 0);
      blob = await canvas.convertToBlob({ type: 'image/png' });
    }
    bmp.close();
    self.postMessage({ id, blob, thumb: t }, t ? [t] : []);
  } catch (err) {
    try {
      bmp.close();
    } catch (e2) {
      /* */
    }
    self.postMessage({ id, error: String(err) });
  }
};
