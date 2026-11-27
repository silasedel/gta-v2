// All plate styles side by side (model/extras.js plateMaterial): node tools/v2/cars/plate_styles.mjs <out.png> [port]
import fs from 'node:fs';
import { withBrowser } from '../browser.mjs';

const [out = 'docs/v2/shots/cars_nov22/plate_styles.png', port = '5237'] =
  process.argv.slice(2);
await withBrowser({ width: 800, height: 400, maxSeconds: 120 }, async (b) => {
  await b.goto(
    `http://127.0.0.1:${port}/src/vehicles/glb/preview.html?cars=sedan1`,
  );
  await b.waitFor('window.ready === true', 90);
  const url = await b.eval(`(async () => {
    const EX = await import('/src/vehicles/model/extras.js');
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 256;
    const c = cv.getContext('2d');
    EX.PLATE_STYLES.forEach((s, i) => {
      const m = EX.plateMaterial({ text: EX.plateText(i * 101 + 7), style: i });
      c.drawImage(m.map.image, (i % 4) * 256, Math.floor(i / 4) * 128);
    });
    return cv.toDataURL('image/png');
  })()`);
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  const errs = b.errors.filter((e) => !/favicon/.test(e));
  if (errs.length) console.log('CONSOLE ERRORS', errs.slice(0, 5));
});
