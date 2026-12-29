// Draws the app icons from a name and a colour: npm run icons -- FIDDIN "#006a4e"
import { launch } from '../tests/browser.mjs';
import { readFileSync } from 'node:fs';
const [name = 'Books', colour = '#006a4e'] = process.argv.slice(2);
const font = readFileSync(new URL('../src/app/fonts/anek-latin.woff2', import.meta.url)).toString('base64');
const b = await launch(), p = await b.newPage();
for (const [file, size, round, scale] of [['icon-192', 192, 0.24, 0.6], ['icon-512', 512, 0.24, 0.6], ['icon-maskable', 512, 0, 0.46], ['apple-touch-icon', 180, 0, 0.56], ['favicon', 64, 0.26, 0.66]]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<style>@font-face{font-family:A;src:url(data:font/woff2;base64,${font});font-weight:400 700;font-stretch:100% 115%}body{margin:0}div{width:${size}px;height:${size}px;border-radius:${size * round}px;background:${colour};color:#fff;display:grid;place-items:center;font:700 ${size * scale}px/1 A;font-stretch:112%;padding-top:${size * 0.03}px;box-sizing:border-box}</style><div>${name[0].toUpperCase()}</div>`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: new URL(`../public/${file}.png`, import.meta.url).pathname, omitBackground: true });
}
await b.close();
